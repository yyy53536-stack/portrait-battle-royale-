(() => {
  const PASS_KEY = "zawbaa-battle-pass-1";
  const SAVE_PREFIX = "zawbaa-save-";
  const XP_PER_TIER = 500;
  const rewards = [
    { id: "storm-mark", name: "شارة حارس العاصفة", kind: "شارة", icon: "✦", preview: ["شخصية", "ملك الزوبعة"] },
    { id: "blue-trail", name: "أثر هبوط البرق", kind: "أثر", icon: "ϟ", preview: ["مظلّة", "هلال وفوانيس"] },
    { id: "storm-warden", name: "زيّ حارس العاصفة", kind: "زيّ", icon: "◈", preview: ["شخصية", "ملك الزوبعة"] },
    { id: "storm-banner", name: "راية راصد العاصفة", kind: "راية", icon: "⚑", preview: ["مظلّة", "جناح صقر"] },
    { id: "thunder-hammer", name: "مطرقة الرعد", kind: "معول", icon: "⚒", preview: ["معول", "مهدّة"] },
    { id: "lightning-flip", name: "شقلبة البرق", kind: "رقصة", icon: "↻", preview: ["رقصة", "لفّة"] },
    { id: "storm-wing", name: "جناح العاصفة", kind: "مظلّة", icon: "⌁", preview: ["مظلّة", "جناح صقر"] },
    { id: "storm-elite", name: "زيّ حارس العاصفة: النخبة", kind: "زيّ أسطوري", icon: "✧", preview: ["شخصية", "أبو دلّة"] },
  ];

  const nativeSetItem = Storage.prototype.setItem;
  const lastProfileXp = new Map();
  let pass = { xp: 0, claimed: [] };
  let host;
  let panelOpen = false;
  let storageWarning = false;
  let previewError = "";

  function readPass() {
    try {
      const saved = JSON.parse(localStorage.getItem(PASS_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          xp: Number.isFinite(saved.xp) && saved.xp > 0 ? Math.floor(saved.xp) : 0,
          claimed: Array.isArray(saved.claimed)
            ? saved.claimed.filter((id) => rewards.some((reward) => reward.id === id))
            : [],
        };
      }
    } catch {
      storageWarning = true;
    }
    return { xp: 0, claimed: [] };
  }

  function persistPass() {
    try {
      nativeSetItem.call(localStorage, PASS_KEY, JSON.stringify(pass));
      storageWarning = false;
    } catch {
      storageWarning = true;
    }
  }

  function updateProfileXp(key, rawValue) {
    if (!key.startsWith(SAVE_PREFIX)) return;
    try {
      const profile = JSON.parse(rawValue);
      const xp = Number.isFinite(profile?.xp) ? Math.max(0, Math.floor(profile.xp)) : 0;
      const previous = lastProfileXp.get(key);
      lastProfileXp.set(key, xp);
      if (previous !== undefined && xp > previous) {
        pass.xp += xp - previous;
        persistPass();
        renderPanel();
      }
    } catch {
      // Ignore non-JSON values; the game's profile store writes JSON.
    }
  }

  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(SAVE_PREFIX)) continue;
      const rawValue = localStorage.getItem(key);
      if (rawValue !== null) {
        const profile = JSON.parse(rawValue);
        lastProfileXp.set(key, Number.isFinite(profile?.xp) ? Math.max(0, Math.floor(profile.xp)) : 0);
      }
    }
    pass = readPass();
  } catch {
    storageWarning = true;
  }

  Storage.prototype.setItem = function (key, value) {
    nativeSetItem.call(this, key, value);
    if (this === localStorage && typeof key === "string" && typeof value === "string") {
      if (key === PASS_KEY) return;
      updateProfileXp(key, value);
    }
  };

  function htmlEscape(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);
  }

  function progress() {
    const earned = Math.min(rewards.length, Math.floor(pass.xp / XP_PER_TIER));
    const currentFloor = earned * XP_PER_TIER;
    const nextTarget = (earned + 1) * XP_PER_TIER;
    const percent = earned === rewards.length
      ? 100
      : Math.max(0, Math.min(100, ((pass.xp - currentFloor) / XP_PER_TIER) * 100));
    return { earned, nextTarget, percent };
  }

  function waitFor(find, timeout = 4000) {
    return new Promise((resolve, reject) => {
      const deadline = performance.now() + timeout;
      const check = () => {
        const element = find();
        if (element) {
          resolve(element);
        } else if (performance.now() >= deadline) {
          reject(new Error("تعذّر العثور على عنصر المعاينة في الخزانة."));
        } else {
          requestAnimationFrame(check);
        }
      };
      check();
    });
  }

  async function previewReward(reward) {
    const app = document.getElementById("root");
    try {
      const returnOrLocker = [...(app?.querySelectorAll("button") || [])]
        .find((button) => ["الخزانة", "رجوع"].includes(button.textContent.trim()));
      if (!returnOrLocker) throw new Error("زرّ الخزانة غير متاح.");
      if (returnOrLocker.textContent.trim() === "الخزانة") returnOrLocker.click();

      const tabName = reward.preview[0];
      const itemName = reward.preview[1];
      const tab = await waitFor(() => [...(app?.querySelectorAll('[role="tab"]') || [])]
        .find((button) => button.textContent.trim() === tabName));
      tab.click();

      const item = await waitFor(() => [...(app?.querySelectorAll('button[aria-label]') || [])]
        .find((button) => button.getAttribute("aria-label").split("،")[0] === itemName));
      item.click();
      previewError = "";
      closePanel();
    } catch (error) {
      previewError = error instanceof Error ? error.message : "تعذّرت معاينة الجائزة.";
      renderPanel();
    }
  }

  function renderPanel() {
    if (!host?.shadowRoot) return;
    const root = host.shadowRoot;
    const shell = root.querySelector(".overlay");
    if (!panelOpen) {
      shell?.remove();
      return;
    }

    const { earned, nextTarget, percent } = progress();
    const cards = rewards.map((reward, index) => {
      const tier = index + 1;
      const unlocked = pass.xp >= tier * XP_PER_TIER;
      const claimed = pass.claimed.includes(reward.id);
      const state = claimed
        ? '<span class="status claimed">تمّ الاستلام</span>'
        : unlocked
          ? `<button class="claim" data-claim="${reward.id}">استلم الجائزة</button>`
          : `<span class="status">${tier * XP_PER_TIER} XP</span>`;
      return `
        <article class="reward ${unlocked ? "unlocked" : ""} ${claimed ? "claimed-card" : ""}">
          <div class="art"><span>${htmlEscape(reward.icon)}</span><small>${htmlEscape(reward.kind)}</small></div>
          <div class="reward-info">
            <p class="tier">المستوى ${tier}</p>
            <h3>${htmlEscape(reward.name)}</h3>
            <div class="actions">
              <button class="preview" data-preview="${reward.id}" aria-label="معاينة ${htmlEscape(reward.name)} على الشخصية">معاينة</button>
              ${state}
            </div>
          </div>
        </article>`;
    }).join("");

    const freshShell = document.createElement("section");
    freshShell.className = "overlay";
    freshShell.setAttribute("role", "dialog");
    freshShell.setAttribute("aria-modal", "true");
    freshShell.setAttribute("aria-labelledby", "pass-title");
    freshShell.innerHTML = `
      <div class="scrim"></div>
      <div class="panel">
        <header class="header">
          <div>
            <p class="eyebrow">موسم جديد · مسار مجاني</p>
            <h2 id="pass-title">حارس العاصفة</h2>
            <p class="intro">العب الجولات واكسب الخبرة وافتح جوائز الموسم.</p>
          </div>
          <button class="close" aria-label="إغلاق">×</button>
        </header>
        <section class="progress-box" aria-label="تقدّم الموسم">
          <div class="progress-copy">
            <strong>خبرة الموسم</strong>
            <span>${pass.xp.toLocaleString("ar")} XP</span>
          </div>
          <div class="track"><span style="width:${percent}%"></span></div>
          <p>${earned === rewards.length ? "اكتملت جميع مستويات الموسم!" : `الجائزة التالية عند ${nextTarget.toLocaleString("ar")} XP`}</p>
          <p class="hint">تحصل على خبرة الموسم من نقاط الخبرة التي تربحها بعد كل جولة.</p>
          <p class="hint">اضغط «معاينة» لتشاهد الغرض على شخصية اللعبة قبل استلامه.</p>
          <p class="hint">المعاينة تستخدم أقرب غرض موجود بالخزانة؛ نماذج الموسم الخاصة لم تُضف بعد.</p>
        </section>
        ${storageWarning ? '<p class="warning" role="status">تعذّر حفظ التقدّم محليًا؛ ستبقى الجوائز متاحة لهذه الجلسة فقط.</p>' : ""}
        ${previewError ? `<p class="preview-error" role="alert">${htmlEscape(previewError)}</p>` : ""}
        <div class="rewards">${cards}</div>
      </div>`;
    shell?.remove();
    root.append(freshShell);
    freshShell.querySelector(".scrim").addEventListener("click", closePanel);
    freshShell.querySelector(".close").addEventListener("click", closePanel);
    freshShell.querySelectorAll("[data-preview]").forEach((button) => {
      button.addEventListener("click", () => {
        const reward = rewards.find((item) => item.id === button.getAttribute("data-preview"));
        if (reward) previewReward(reward);
      });
    });
    freshShell.querySelectorAll("[data-claim]").forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.getAttribute("data-claim");
        const rewardIndex = rewards.findIndex((reward) => reward.id === id);
        if (rewardIndex < 0 || pass.xp < (rewardIndex + 1) * XP_PER_TIER || pass.claimed.includes(id)) return;
        pass = { ...pass, claimed: [...pass.claimed, id] };
        persistPass();
        renderPanel();
      });
    });
  }

  function closePanel() {
    panelOpen = false;
    renderPanel();
  }

  function ensureHost() {
    if (!document.body) return;
    if (!host) {
      host = document.createElement("span");
      host.className = "battle-pass-host";
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `
        <style>
          :host {
            --bp-ink: var(--color-ink, #07262f);
            --bp-sea: var(--color-sea, #0f3d48);
            --bp-tide: var(--color-tide, #1b6470);
            --bp-cream: var(--color-cream, #fff3da);
            --bp-saffron: var(--color-saffron, #ffc21a);
            --bp-coral: var(--color-coral, #e5533d);
            --bp-leaf: var(--color-leaf, #7ddc5a);
            display: none;
            align-self: center;
            color: var(--bp-cream);
            font-family: var(--font-display, "Lalezar", "Changa", sans-serif);
          }
          .launcher { display: inline-flex; width: 70px; height: 40px; align-items: center; justify-content: center; gap: 3px; padding: 0 5px; clip-path: polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px); border: 2px solid var(--bp-saffron); background: var(--bp-sea); color: var(--bp-cream); font: 800 11px/1 var(--font-display, "Lalezar", "Changa", sans-serif); cursor: pointer; }
          .launcher span { color: var(--bp-saffron); font-size: 17px; }
          .overlay { position: fixed; inset: 0; z-index: 99999; display: grid; place-items: center; padding: max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom)); background: rgb(7 38 47 / 82%); color: var(--bp-cream); font-family: var(--font-display, "Lalezar", "Changa", sans-serif); }
          .panel { display: flex; flex-direction: column; width: min(880px,100%); max-height: 92dvh; overflow: hidden; clip-path: polygon(16px 0,calc(100% - 16px) 0,100% 16px,100% calc(100% - 16px),calc(100% - 16px) 100%,16px 100%,0 calc(100% - 16px),0 16px); border: 3px solid var(--bp-saffron); background: var(--bp-ink); box-shadow: 0 18px 70px rgb(0 0 0 / 65%); }
          .header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 20px 20px 14px; border-bottom: 2px solid var(--bp-tide); background: var(--bp-sea); }
          .eyebrow { margin: 0 0 5px; color: var(--bp-saffron); font-size: 12px; font-weight: 800; }
          h2 { margin: 0; color: var(--bp-cream); font-family: var(--font-display, "Lalezar", "Changa", sans-serif); font-size: clamp(24px,6vw,36px); line-height: 1.15; text-shadow: 0 3px 0 var(--bp-coral); }
          .intro { margin: 5px 0 0; color: var(--bp-cream); font-size: 14px; }
          .close { flex: 0 0 38px; width: 38px; height: 38px; clip-path: polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px); border: 2px solid var(--bp-tide); background: var(--bp-ink); color: var(--bp-cream); font-size: 28px; line-height: 1; cursor: pointer; }
          .progress-box { margin: 14px 18px 10px; padding: 12px 14px; clip-path: polygon(12px 0,calc(100% - 12px) 0,100% 12px,100% calc(100% - 12px),calc(100% - 12px) 100%,12px 100%,0 calc(100% - 12px),0 12px); border: 2px solid var(--bp-tide); background: var(--bp-sea); }
          .progress-copy { display: flex; justify-content: space-between; gap: 10px; font-size: 15px; }
          .progress-copy span { color: var(--bp-saffron); font-weight: 900; }
          .track { height: 10px; margin-top: 9px; overflow: hidden; background: var(--bp-ink); }
          .track span { display: block; height: 100%; background: linear-gradient(90deg,var(--bp-leaf),var(--bp-saffron)); transition: width .25s; }
          .progress-box p { margin: 6px 0 0; color: var(--bp-cream); font-size: 12px; }
          .progress-box .hint { color: var(--bp-cream); opacity: .8; }
          .warning,.preview-error { margin: 0 18px 8px; color: var(--bp-saffron); font-size: 13px; }
          .preview-error { color: #ff9a87; }
          .rewards { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; overflow-y: auto; padding: 5px 18px 18px; overscroll-behavior: contain; }
          .reward { display: flex; min-height: 90px; gap: 10px; padding: 9px; clip-path: polygon(11px 0,calc(100% - 11px) 0,100% 11px,100% calc(100% - 11px),calc(100% - 11px) 100%,11px 100%,0 calc(100% - 11px),0 11px); border: 2px solid var(--bp-tide); background: var(--bp-sea); opacity: .82; }
          .reward.unlocked { border-color: var(--bp-leaf); opacity: 1; }
          .reward.claimed-card { border-color: var(--bp-saffron); }
          .art { display: grid; flex: 0 0 62px; align-content: center; justify-items: center; gap: 3px; clip-path: polygon(9px 0,calc(100% - 9px) 0,100% 9px,100% calc(100% - 9px),calc(100% - 9px) 100%,9px 100%,0 calc(100% - 9px),0 9px); background: var(--bp-ink); color: var(--bp-saffron); }
          .art span { font-size: 27px; font-weight: 900; line-height: 1; }
          .art small { color: var(--bp-cream); font-size: 9px; }
          .reward-info { min-width: 0; display: flex; flex: 1; flex-direction: column; align-items: flex-start; justify-content: center; gap: 3px; }
          .tier { margin: 0; color: var(--bp-saffron); font-size: 10px; font-weight: 800; }
          h3 { margin: 0; color: var(--bp-cream); font-family: var(--font-display, "Lalezar", "Changa", sans-serif); font-size: 13px; line-height: 1.35; }
          .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
          .preview,.claim,.status { margin-top: 3px; padding: 4px 8px; clip-path: polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px); font: 800 11px var(--font-display, "Lalezar", "Changa", sans-serif); }
          .preview { border: 1px solid var(--bp-saffron); background: var(--bp-sea); color: var(--bp-cream); cursor: pointer; }
          .claim { border: 1px solid var(--bp-saffron); background: var(--bp-saffron); color: var(--bp-ink); cursor: pointer; }
          .status { border: 1px solid var(--bp-tide); background: var(--bp-ink); color: var(--bp-cream); opacity: .82; }
          .status.claimed { border-color: var(--bp-leaf); color: var(--bp-leaf); }
          button:focus-visible { outline: 2px solid var(--bp-cream); outline-offset: 2px; }
          @media (min-width: 620px) { .rewards { grid-template-columns: repeat(4,minmax(0,1fr)); } .reward { flex-direction: column; } .art { min-height: 82px; flex-basis: auto; } .reward-info { align-items: center; text-align: center; } }
          @media (max-width: 360px) { .header { padding: 16px 13px 10px; } .progress-box { margin-inline: 12px; } .rewards { gap: 7px; padding-inline: 12px; } .reward { gap: 7px; padding: 7px; } .art { flex-basis: 48px; } }
          @media (prefers-reduced-motion: reduce) { *,*::before,*::after { scroll-behavior: auto !important; transition-duration: .01ms !important; } }
        </style>
        <button class="launcher" type="button" aria-label="افتح باتل باس الموسم"><span aria-hidden="true">⚡</span>الموسم</button>`;
      root.querySelector(".launcher").addEventListener("click", () => {
        panelOpen = true;
        renderPanel();
        root.querySelector(".close")?.focus();
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && panelOpen) closePanel();
      });
      document.body.append(host);
    }

    const root = document.getElementById("root");
    const lobbyButton = [...(root?.querySelectorAll("button") || [])]
      .find((button) => button.textContent.includes("المهمّات"));
    if (lobbyButton?.parentElement) {
      if (host.parentElement !== lobbyButton.parentElement) {
        lobbyButton.parentElement.insertBefore(host, lobbyButton.nextSibling);
      }
      host.style.display = "inline-flex";
    } else {
      host.style.display = "none";
      if (panelOpen) closePanel();
    }
  }

  function start() {
    ensureHost();
    let updateScheduled = false;
    new MutationObserver(() => {
      if (updateScheduled) return;
      updateScheduled = true;
      requestAnimationFrame(() => {
        updateScheduled = false;
        ensureHost();
      });
    }).observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
