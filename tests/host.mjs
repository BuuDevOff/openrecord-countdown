// A small stand-in for Open Record: it runs the packed plugin in Open Record's
// own script engine (`or script-host`) and speaks protocol 1 over the pipes.
// For development and tests only. OR names the `or` program.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const OR = process.env.OR ?? "or";

/** Pack the plugin of `folder` into `into`, and return the unpacked package. */
export function pack(folder, into) {
  fs.rmSync(into, { recursive: true, force: true });
  fs.mkdirSync(path.join(into, "package"), { recursive: true });
  const run = (program, words) => {
    const done = spawnSync(program, words, { cwd: into, encoding: "utf8" });
    if (done.status !== 0) throw new Error(`${program} ${words.join(" ")}: ${done.error ?? done.stderr}`);
  };
  run(OR, ["plugin", "key", "test.seed"]);
  run(OR, ["plugin", "pack", path.resolve(folder), "--key", "test.seed", "--out", "test.orplugin"]);
  run("tar", ["-xf", "test.orplugin", "-C", "package"]);
  return path.join(into, "package");
}

/** One run of the plugin. */
export class Run {
  /** What the plugin said: log lines, notifications and its last error. */
  said = [];
  /** The settings and the actions it offered. */
  settings = [];
  actions = [];
  #bytes = Buffer.alloc(0);
  #frame = null;
  #waiting = [];
  #messages = [];
  #seq = 0;
  /** Whether it may offer actions, the last thing it does as it starts. */
  #offers;

  constructor(folder, data, env = {}) {
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, "openrecord-plugin.json"), "utf8"));
    this.data = data;
    fs.mkdirSync(path.join(data, "store"), { recursive: true });
    const words = ["script-host", manifest.entry.any, "--package", path.resolve(folder)];
    this.process = spawn(OR, words, { cwd: data, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "inherit"] });
    this.process.stdin.on("error", () => {});
    this.process.stdout.on("data", (bytes) => this.#read(bytes));
    this.ended = new Promise((done) => this.process.on("exit", done));
    this.ended.then(() => this.#waiting.splice(0).forEach((one) => one(null)));
    const granted = manifest.capabilities.map((one) => (typeof one === "string" ? one : Object.keys(one)[0]));
    this.#offers = granted.includes("hotkeys");
    this.#send({ type: "hello", protocol: 1, host_api: manifest.host_api, plugin_id: manifest.id, granted });
  }

  #send(message) {
    const body = Buffer.from(JSON.stringify(message));
    const head = Buffer.alloc(4);
    head.writeUInt32LE(body.length);
    this.process.stdin.write(Buffer.concat([head, body]));
  }

  #read(bytes) {
    this.#bytes = this.#bytes.length ? Buffer.concat([this.#bytes, bytes]) : bytes;
    for (;;) {
      if (this.#frame) {
        if (this.#bytes.length < this.#frame.bytes) return;
        const rgba = this.#bytes.subarray(0, this.#frame.bytes);
        this.#bytes = this.#bytes.subarray(this.#frame.bytes);
        const message = this.#frame;
        this.#frame = null;
        this.#on({ ...message, rgba });
        continue;
      }
      if (this.#bytes.length < 4) return;
      const length = this.#bytes.readUInt32LE();
      if (this.#bytes.length < 4 + length) return;
      const message = JSON.parse(this.#bytes.toString("utf8", 4, 4 + length));
      this.#bytes = this.#bytes.subarray(4 + length);
      if (message.type === "video-frame") this.#frame = message;
      else this.#on(message);
    }
  }

  #on(message) {
    if (message.type === "log") this.said.push(message.text);
    else if (message.type === "failed") this.said.push(message.reason);
    else if (message.type === "request") {
      const { call } = message;
      if (call.op === "store") fs.writeFileSync(path.join(this.data, "store", call.key), call.value);
      if (call.op === "notify") this.said.push(call.text);
      if (call.op === "offer-settings") this.settings = call.settings;
      if (call.op === "offer-actions") this.actions = call.actions;
      this.#send({ type: "reply", id: message.id, outcome: "done" });
    } else {
      const waiting = this.#waiting.shift();
      if (waiting) waiting(message);
      else this.#messages.push(message);
    }
  }

  #next() {
    if (this.#messages.length) return Promise.resolve(this.#messages.shift());
    if (this.process.exitCode !== null) return Promise.resolve(null);
    return new Promise((done) => this.#waiting.push(done));
  }

  /** The settings a source of the scene has, before it is first drawn. */
  set(picture, settings) {
    const values = {};
    for (const one of this.settings) values[one.key] = String(one.default ?? "");
    this.#send({ type: "picture-settings", picture, settings: { ...values, ...settings } });
  }

  /** Ask for a picture: `{ width, height, rgba, ms }`, or `ms` alone when nothing changed. */
  async draw(picture) {
    const start = performance.now();
    this.#seq += 1;
    this.#send({ type: "draw-frame", seq: this.#seq, time_us: Math.round(start * 1000), picture });
    const answer = await this.#next();
    if (!answer) throw new Error(`the plugin stopped: ${this.said.join(" | ")}`);
    return { ...answer, ms: performance.now() - start };
  }

  /** Wait for what the plugin offers as it starts. */
  async ready() {
    const welcome = await this.#next();
    if (welcome?.type !== "welcome") throw new Error(`the plugin did not start: ${this.said.join(" | ")}`);
    for (let tries = 0; this.#offers && this.actions.length === 0; tries += 1) {
      if (tries > 1000 || this.process.exitCode !== null) throw new Error(`no action was offered: ${this.said.join(" | ")}`);
      await new Promise((done) => setTimeout(done, 5));
    }
    return this;
  }

  action(action) {
    this.#send({ type: "action", action });
  }

  endPicture(picture) {
    this.#send({ type: "end-picture", picture });
  }

  async stop() {
    this.#send({ type: "shutdown" });
    await this.ended;
  }
}
