/* =========================================================
   流程控制
   1. 打开页面：显示「点击屏幕」，标题隐藏
   2. 点击屏幕（或回车/空格）：标题「没想到你会找到这里」在正中出现
   3. 1 秒后：标题移到屏幕上方，出现密码输入框
   4. 输入密码：浏览器用 WebCrypto 解密（AES-256-GCM，密钥由密码经
      PBKDF2-SHA256 派生）。密码正确才解得出内容；错误则提示重试。
   5. 显示后内容永久停留，不会复位。

   注意：页面源码里只有密文，没有密码，也没有原文。
   ========================================================= */
(() => {
  "use strict";

  /* 密文数据：想改密码/改内容需要重新生成这组数据 */
  const CRYPTO = {
    iterations: 600000,
    salt: "/ZjBESan/X8P1Q9xl4ciuw==",
    iv: "447a4lzXn9j1PlwL",
    ct: "9pnF+cryOIr5l7q31yKAs+r/QyPQUQGlOHwxYCjRJTQxOh+fsvpt3027T7vkdf3wxVFML6P5ZB+AoSVXgIuTHGXuMHak0R1BYEAUEea5SldayqnvjzPSPlCXqygyB+KfVTZk3puQr0RVSZ7E+T+Y6y4tq4Hp16C7yA+phPjav0Oy9VI6lfS4bUcrhpH9GjZMf8bSvWDOv7iD2jujBkbZE8/DmEh7hUiF4UUEcZjOb9VkrOC6Rnt7p2P43DQ8vxSGUvcaFBUu3wCP2K4417ApABGHbWkhmv2tr68c590v5kbEJH74R0luHNHT7yR8jPfaDVmqPfXqZqAOX4qsxbB1txg0QKRh+hgFn7IvpshpdibTid+UG9emL9nZbZLHIKFN9N3nd1nzVAjRdB+UM5Q7V3UHk9XX5z79LJNJcWdbezkr0Nd1y7oJ97FAkPp+1/9CJfveG8AQhwcai6vX+vB+yPATC8HZ7KkL0I1ImHcgHIAJg0+Qid857F3caduJNBIP24ePiwtcqKdFxWtw4B9E947+Dmz83XD7vpSbIGGEyHN6qNYZXyOdUEo+CbrDRxbwDwzGp+OFdT7vPyh7ZQs9LZ3UvpAe+gf+dKu40o9nqjTPGpt+Sr16JeYUhH1kGOpENLX1O1kNDyzRerNPJ1DvwTrIWRZ6CQC/vAmoexziI/eP0wJw8skVRI4/5kGjVh3z2qWVRjacxJGsQ3+8gzaiqQRhrwFhMGs7NCA6x3LDBUwb6yK1XVFOuo9PWBIhSbXzdjUgKQ2ARcVX3wWBNklz7HkKuF03hy6sOpNU09dwvgn/GDyFtGIYThbCHVzxBut3Jnguo3o2Nr7Wuw2gdMiX/3v8KVy+G8Sb+2m1L6sUmry/p4VzX3tzyWfidV0o/5MDAdzm2onOC51wSERvksW6UVhFKbCP8WUqVjidFFVI18XM3eAT0uHJyP0KBOGeoV7VMShubyY0n0fjkU+MAY8GdJz6ktCVmiXg8mkEQqG0rYoFATJr2mSjuc4ot4sv/o0l8B+0TIhQfB6wZMQ0Bw08fUyQmRNVxmzFXQgy/W7SfvY6wb9uV8Y4BhSi8kjvIXwOf19gIEB0S40vKrPW18MAP3ZS9EKZ2H9vWpo1",
  };

  /* 点击标题后多久移到上方并显示密码框（毫秒） */
  const MOVE_DELAY = 1000;

  const body = document.body;
  const hint = document.getElementById("hint");
  const phrase = document.getElementById("phrase");
  const gate = document.getElementById("gate");
  const form = document.getElementById("gate-form");
  const input = document.getElementById("password-input");
  const msg = document.getElementById("gate-msg");
  const poemWrap = document.getElementById("poem-wrap");
  const poem = document.getElementById("poem");
  const submitBtn = form ? form.querySelector(".gate-btn") : null;
  if (!phrase || !gate || !form || !input || !msg || !poemWrap || !poem) return;

  const prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const canAutoFocus = window.matchMedia("(pointer: fine)").matches;

  /* ---------- 渐变色 ---------- */
  const STOPS = [
    [255, 255, 255],
    [199, 210, 254],
    [240, 171, 252],
    [125, 211, 252],
  ];

  function lerpColor(t) {
    const seg = Math.min(
      Math.floor(t * (STOPS.length - 1)),
      STOPS.length - 2
    );
    const f = t * (STOPS.length - 1) - seg;
    const a = STOPS[seg];
    const b = STOPS[seg + 1];
    return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
  }

  /* ---------- 把标题文字拆成逐字 span ---------- */
  function splitAll(container, stepMs, firstDelayMs, preserveSpaces) {
    const lines = Array.from(container.querySelectorAll(".line"));
    const texts = lines.map((line) =>
      preserveSpaces
        ? line.textContent.replace(/\r?\n/g, "").trim()
        : line.textContent.replace(/\s+/g, "")
    );
    const totalChars = texts.reduce((n, t) => n + Array.from(t).length, 0);
    const indexRef = { value: 0 };
    const all = [];

    lines.forEach((line, li) => {
      const spans = Array.from(texts[li]).map((ch) => {
        const t = totalChars > 1 ? indexRef.value / (totalChars - 1) : 0;
        const [r, g, b] = lerpColor(t);
        const span = document.createElement("span");
        span.className = "char";
        span.textContent = ch === " " ? "\u00A0" : ch;
        span.style.color = `rgb(${r}, ${g}, ${b})`;
        span.style.textShadow = `0 0 18px rgba(${r}, ${g}, ${b}, 0.42)`;
        span.style.transitionDelay = prefersReduced
          ? "0s"
          : `${firstDelayMs + indexRef.value * stepMs}ms`;
        indexRef.value += 1;
        return span;
      });
      line.textContent = "";
      spans.forEach((s) => line.appendChild(s));
      all.push(...spans);
    });

    return all;
  }

  const phraseChars = splitAll(phrase, 70, 120, false);

  /* ---------- 解密 ---------- */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function decryptWithPassword(password) {
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle) throw new Error("WebCrypto unavailable");

    const enc = new TextEncoder();
    const keyMaterial = await subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const key = await subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: b64ToBytes(CRYPTO.salt),
        iterations: CRYPTO.iterations,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const plainBuf = await subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(CRYPTO.iv) },
      key,
      b64ToBytes(CRYPTO.ct)
    );
    return new TextDecoder().decode(plainBuf);
  }

  /* ---------- 把解密出的文字逐行拆成 span ---------- */
  function buildPoem(text) {
    const rawLines = text
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const totalChars = rawLines.reduce(
      (n, l) => n + Array.from(l).length,
      0
    );
    let idx = 0;
    const all = [];
    poem.textContent = "";

    rawLines.forEach((raw) => {
      const lineEl = document.createElement("span");
      lineEl.className = "line";
      Array.from(raw).forEach((ch) => {
        const t = totalChars > 1 ? idx / (totalChars - 1) : 0;
        const [r, g, b] = lerpColor(t);
        const span = document.createElement("span");
        span.className = "char";
        span.textContent = ch === " " ? "\u00A0" : ch;
        span.style.color = `rgb(${r}, ${g}, ${b})`;
        span.style.textShadow = `0 0 18px rgba(${r}, ${g}, ${b}, 0.42)`;
        span.style.transitionDelay = prefersReduced
          ? "0s"
          : `${380 + idx * 20}ms`;
        lineEl.appendChild(span);
        all.push(span);
        idx += 1;
      });
      poem.appendChild(lineEl);
    });

    return all;
  }

  /* ---------- 流程状态 ---------- */
  let started = false;
  let unlocked = false;
  let busy = false;

  function start() {
    if (started) return;
    started = true;
    body.classList.add("revealed");
    phraseChars.forEach((c) => c.classList.add("on"));

    window.setTimeout(() => {
      if (hint) hint.hidden = true;
    }, prefersReduced ? 0 : 500);

    window.setTimeout(moveUp, prefersReduced ? 300 : MOVE_DELAY);
  }

  function moveUp() {
    body.classList.add("moved");
    gate.hidden = false;
    if (canAutoFocus) {
      window.setTimeout(
        () => {
          try {
            input.focus({ preventScroll: true });
          } catch {
            input.focus();
          }
        },
        prefersReduced ? 0 : 500
      );
    }
  }

  function showPoem(poemChars) {
    gate.classList.add("gate-out");
    window.setTimeout(
      () => {
        gate.hidden = true;
        poemWrap.hidden = false;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            poemChars.forEach((c) => c.classList.add("on"));
          });
        });
      },
      prefersReduced ? 0 : 420
    );
  }

  function shake() {
    gate.classList.remove("shake");
    void gate.offsetWidth;
    gate.classList.add("shake");
  }

  gate.addEventListener("animationend", (e) => {
    if (e.target === gate) gate.classList.remove("shake");
  });

  /* ---------- 事件 ---------- */
  document.addEventListener("click", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!started) start();
  });

  document.addEventListener("keydown", (e) => {
    if (!started && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      start();
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (unlocked || busy) return;

    const value = input.value.trim();
    if (!value) {
      msg.textContent = "请先输入密码";
      input.focus();
      return;
    }

    busy = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const text = await decryptWithPassword(value);
      unlocked = true;
      msg.textContent = "";
      const poemChars = buildPoem(text);
      showPoem(poemChars);
    } catch {
      msg.textContent = "密码不对，再试试";
      shake();
      input.focus();
      input.select();
    } finally {
      busy = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  input.addEventListener("input", () => {
    if (msg.textContent) msg.textContent = "";
  });
})();
