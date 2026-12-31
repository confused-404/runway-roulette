import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, "../web");
const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";

const WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME_PAYLOAD = 4 * 1024 * 1024; // 4 MiB safety limit
const MAX_PLAYERS_PER_ROOM = 5;
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

// ---------------------------------------------------------------------------
// Minimal RFC6455 WebSocket Connection Wrapper (Zero Dependencies)
// ---------------------------------------------------------------------------

function encodeFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf);
  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

class WsClient {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.closed = false;
    this.isAlive = true;

    this.roomCode = null;
    this.slot = -1;
    this.name = "Controller";

    this._recvBuf = Buffer.alloc(0);
    this._fragOpcode = 0;
    this._fragChunks = [];
    this._fragTotalLen = 0;

    socket.setNoDelay(true);
    socket.on("data", (chunk) => this._onData(chunk));
    socket.on("end", () => {
      if (!socket.destroyed) socket.end();
      this._handleClosed();
    });
    socket.on("close", () => this._handleClosed());
    socket.on("error", () => this._handleClosed());
  }

  sendJson(obj) {
    if (this.closed || this.socket.destroyed) return;
    try {
      const frame = encodeFrame(0x1, Buffer.from(JSON.stringify(obj), "utf8"));
      this.socket.write(frame);
    } catch {
      this._handleClosed();
    }
  }

  sendPing() {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch {
      this._handleClosed();
    }
  }

  close(code = 1000, reason = "") {
    if (this.closed) return;
    this.closed = true;
    try {
      const reasonBuf = Buffer.from(reason, "utf8");
      const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      reasonBuf.copy(payload, 2);
      if (!this.socket.destroyed) {
        this.socket.end(encodeFrame(0x8, payload));
      }
    } catch {
      this.socket.destroy();
    }
    this.onClose(this);
  }

  _handleClosed() {
    if (this.closed) return;
    this.closed = true;
    this.onClose(this);
  }

  _onData(chunk) {
    if (this.closed) return;
    this._recvBuf = this._recvBuf.length === 0 ? chunk : Buffer.concat([this._recvBuf, chunk]);

    while (this._recvBuf.length >= 2) {
      const b0 = this._recvBuf[0];
      const b1 = this._recvBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._recvBuf.length < 4) return;
        payloadLen = this._recvBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._recvBuf.length < 10) return;
        const bigLen = this._recvBuf.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_FRAME_PAYLOAD)) {
          this.close(1009, "Message too large");
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_FRAME_PAYLOAD) {
        this.close(1009, "Message too large");
        return;
      }

      const maskLen = masked ? 4 : 0;
      const frameTotalLen = offset + maskLen + payloadLen;
      if (this._recvBuf.length < frameTotalLen) return;

      let payload;
      if (masked) {
        const mask0 = this._recvBuf[offset];
        const mask1 = this._recvBuf[offset + 1];
        const mask2 = this._recvBuf[offset + 2];
        const mask3 = this._recvBuf[offset + 3];
        const mask = [mask0, mask1, mask2, mask3];
        const start = offset + 4;
        payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = this._recvBuf[start + i] ^ mask[i & 3];
        }
      } else {
        payload = Buffer.from(this._recvBuf.subarray(offset, offset + payloadLen));
      }

      this._recvBuf = this._recvBuf.subarray(frameTotalLen);

      // Control frames (Close, Ping, Pong)
      if (opcode === 0x8) {
        if (!this.socket.destroyed) {
          try {
            this.socket.end(encodeFrame(0x8, payload.subarray(0, 2)));
          } catch {
            // ignore
          }
        }
        this._handleClosed();
        return;
      }
      if (opcode === 0x9) {
        if (!this.socket.destroyed) {
          try {
            this.socket.write(encodeFrame(0xA, payload));
          } catch {
            // ignore
          }
        }
        continue;
      }
      if (opcode === 0xA) {
        this.isAlive = true;
        continue;
      }

      // Data frames (Text, Binary, Continuation)
      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          if (opcode === 0x1) {
            this._emitText(payload.toString("utf8"));
          }
        } else {
          this._fragOpcode = opcode;
          this._fragChunks = [payload];
          this._fragTotalLen = payload.length;
        }
      } else if (opcode === 0x0 && this._fragOpcode !== 0) {
        this._fragTotalLen += payload.length;
        if (this._fragTotalLen > MAX_FRAME_PAYLOAD) {
          this.close(1009, "Fragmented message too large");
          return;
        }
        this._fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this._fragChunks, this._fragTotalLen);
          const op = this._fragOpcode;
          this._fragOpcode = 0;
          this._fragChunks = [];
          this._fragTotalLen = 0;
          if (op === 0x1) {
            this._emitText(full.toString("utf8"));
          }
        }
      }
    }
  }

  _emitText(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      this.sendJson({ type: "error", message: "Invalid JSON message" });
      return;
    }
    this.onMessage(this, parsed);
  }
}

// ---------------------------------------------------------------------------
// 1-5 Player Host-Authoritative Room Relay
// ---------------------------------------------------------------------------

/** @type {Map<string, { code: string, hostSlot: number, players: Map<number, WsClient> }>} */
const rooms = new Map();
/** @type {Set<WsClient>} */
const allClients = new Set();

function generateRoomCode() {
  for (let attempt = 0; attempt < 200; attempt++) {
    let code = "";
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString("hex").toUpperCase();
}

function sanitizeName(raw, fallback) {
  const s = typeof raw === "string" ? raw.trim().slice(0, 18) : "";
  return s.length > 0 ? s : fallback;
}

function broadcastRoomState(room) {
  const playersList = Array.from(room.players.values())
    .sort((a, b) => a.slot - b.slot)
    .map((p) => ({ slot: p.slot, name: p.name }));

  for (const client of room.players.values()) {
    client.sendJson({
      type: "room_state",
      code: room.code,
      host_slot: room.hostSlot,
      your_slot: client.slot,
      players: playersList,
    });
  }
}

function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  const oldSlot = client.slot;
  client.roomCode = null;
  client.slot = -1;

  if (!room) return;
  room.players.delete(oldSlot);

  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  // Promote lowest remaining slot if the host disconnected
  if (room.hostSlot === oldSlot) {
    const remainingSlots = Array.from(room.players.keys()).sort((a, b) => a - b);
    room.hostSlot = remainingSlots[0];
  }

  broadcastRoomState(room);
}

function handleClientMessage(client, msg) {
  if (!msg || typeof msg.type !== "string") return;

  switch (msg.type) {
    case "create_room": {
      leaveCurrentRoom(client);
      const code = generateRoomCode();
      client.roomCode = code;
      client.slot = 0;
      client.name = sanitizeName(msg.name, "Controller 1");

      const room = {
        code,
        hostSlot: 0,
        players: new Map([[0, client]]),
      };
      rooms.set(code, room);
      broadcastRoomState(room);
      break;
    }

    case "join_room": {
      const code = typeof msg.code === "string" ? msg.code.trim().toUpperCase() : "";
      const room = rooms.get(code);
      if (!room) {
        client.sendJson({ type: "error", message: `Room "${code}" not found` });
        return;
      }

      if (client.roomCode === code) {
        broadcastRoomState(room);
        return;
      }

      if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
        client.sendJson({ type: "error", message: "Room full (max 5 players)" });
        return;
      }

      leaveCurrentRoom(client);

      let freeSlot = -1;
      for (let s = 0; s < MAX_PLAYERS_PER_ROOM; s++) {
        if (!room.players.has(s)) {
          freeSlot = s;
          break;
        }
      }
      if (freeSlot === -1) {
        client.sendJson({ type: "error", message: "Room full (max 5 players)" });
        return;
      }

      client.roomCode = code;
      client.slot = freeSlot;
      client.name = sanitizeName(msg.name, `Controller ${freeSlot + 1}`);
      room.players.set(freeSlot, client);
      broadcastRoomState(room);
      break;
    }

    case "start_game": {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || client.slot !== room.hostSlot) {
        client.sendJson({ type: "error", message: "Only the room host can start the game" });
        return;
      }

      const levelIdx = Number(msg.level_idx ?? msg.levelIdx ?? 0) || 0;
      const assistMode = Boolean(msg.assist_mode ?? msg.assistMode ?? false);
      const playerCount = room.players.size;

      const payload = {
        type: "game_started",
        level_idx: levelIdx,
        levelIdx,
        player_count: playerCount,
        playerCount,
        assist_mode: assistMode,
        assistMode,
      };

      for (const peer of room.players.values()) {
        peer.sendJson(payload);
      }
      break;
    }

    case "restart_game": {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || client.slot !== room.hostSlot) return;

      for (const peer of room.players.values()) {
        if (peer.slot !== room.hostSlot) {
          peer.sendJson({ type: "restart_game" });
        }
      }
      break;
    }

    case "input": {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const host = room.players.get(room.hostSlot);
      if (!host || host === client) return;

      const mx = Number(msg.mx ?? msg.moveX ?? 0) || 0;
      const my = Number(msg.my ?? msg.moveY ?? 0) || 0;
      const btn = (Number(msg.btn ?? msg.buttons ?? 0) | 0) >>> 0;

      host.sendJson({
        type: "remote_input",
        slot: client.slot,
        mx,
        my,
        btn,
      });
      break;
    }

    case "host_static":
    case "level_static": {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || client.slot !== room.hostSlot) return;

      const data = msg.data ?? msg.levelStatic;
      for (const peer of room.players.values()) {
        if (peer.slot !== room.hostSlot) {
          peer.sendJson({ type: "level_static", data });
        }
      }
      break;
    }

    case "host_state":
    case "state": {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || client.slot !== room.hostSlot) return;

      const data = msg.data ?? msg.state;
      for (const peer of room.players.values()) {
        if (peer.slot !== room.hostSlot) {
          peer.sendJson({ type: "state_snapshot", data });
        }
      }
      break;
    }

    default:
      break;
  }
}

function handleClientClose(client) {
  allClients.delete(client);
  leaveCurrentRoom(client);
}

// ---------------------------------------------------------------------------
// HTTP Static Server + WebSocket Upgrade Handler
// ---------------------------------------------------------------------------

function serveStaticFile(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  let pathname;
  try {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  if (pathname === "/") pathname = "/index.html";

  const relativePath = pathname.replace(/^\/+/, "");
  const filePath = path.resolve(WEB_DIR, relativePath);

  // Prevent directory traversal outside web/
  if (filePath !== WEB_DIR && !filePath.startsWith(WEB_DIR + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Cache-Control": "no-cache",
    });

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      }
      res.end("Internal Server Error");
    });
    stream.pipe(res);
  });
}

const server = http.createServer(serveStaticFile);

server.on("upgrade", (req, socket, head) => {
  let pathname = "";
  try {
    pathname = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    socket.destroy();
    return;
  }

  const upgradeHeader = (req.headers.upgrade || "").toLowerCase();
  const wsKey = req.headers["sec-websocket-key"];

  if (pathname !== "/ws" || upgradeHeader !== "websocket" || typeof wsKey !== "string") {
    socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash("sha1")
    .update(wsKey + WS_MAGIC_GUID)
    .digest("base64");

  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
      "\r\n"
  );

  const client = new WsClient(socket, handleClientMessage, handleClientClose);
  allClients.add(client);

  if (head && head.length > 0) {
    client._onData(head);
  }
});

// Keepalive ping every 30s to clean up dead sockets
const heartbeatInterval = setInterval(() => {
  for (const client of allClients) {
    if (!client.isAlive) {
      client.close(1001, "Heartbeat timeout");
      continue;
    }
    client.isAlive = false;
    client.sendPing();
  }
}, 30_000);
heartbeatInterval.unref();

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log(`RUNWAY RUSH server listening on http://${displayHost}:${PORT}`);
  console.log(`Static files: ${WEB_DIR}`);
  console.log(`WebSocket relay: ws://${displayHost}:${PORT}/ws`);
});
