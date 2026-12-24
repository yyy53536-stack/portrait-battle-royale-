(() => {
  const PASS_KEY = "zawbaa-battle-pass-1";
  const SAVE_PREFIX = "zawbaa-save-";
  const XP_PER_TIER = 500;
  const rewards = [
    { id: "storm-mark", name: "شارة حارس العاصفة", kind: "شارة", icon: "✦" },
    { id: "blue-trail", name: "أثر هبوط البرق", kind: "أثر", icon: "ϟ" },
    { id: "storm-warden", name: "زيّ حارس العاصفة", kind: "زيّ", icon: "◈" },
    { id: "storm-banner", name: "راية راصد العاصفة", kind: "راية", icon: "⚑" },
    { id: "thunder-hammer", name: "مطرقة الرعد", kind: "معول", icon: "⚒" },
    { id: "lightning-flip", name: "شقلبة البرق", kind: "رقصة", icon: "↻" },
    { id: "storm-wing", name: "جناح العاصفة", kind: "مظلّة", icon: "⌁" },
    { id: "storm-elite", name: "زيّ حارس العاصفة: النخبة", kind: "زيّ أسطوري", icon: "✧" },
  ];

  const nativeSetItem = Storage.prototype.setItem;
  const lastProfileXp = new Map();
  let pass = { xp: 0, claimed: [] };
  let host;
  let panelOpen = false;
  let storageWarning = false;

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
            ${state}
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
        </section>
        ${storageWarning ? '<p class="warning" role="status">تعذّر حفظ التقدّم محليًا؛ ستبقى الجوائز متاحة لهذه الجلسة فقط.</p>' : ""}
        <div class="rewards">${cards}</div>
      </div>`;
    shell?.remove();
    root.append(freshShell);
    freshShell.querySelector(".scrim").addEventListener("click", closePanel);
    freshShell.querySelector(".close").addEventListener("click", closePanel);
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
          :host { display: none; align-self: center; font-family: system-ui, "Noto Sans Arabic", Tahoma, sans-serif; color: #fff3d4; }
          .launcher { display: inline-flex; width: 70px; height: 40px; align-items: center; justify-content: center; gap: 3px; padding: 0 5px; border: 1px solid #ffc94a; background: linear-gradient(135deg,#164c52,#092c34); color: #fff3d4; font: 800 11px/1 system-ui,"Noto Sans Arabic",Tahoma,sans-serif; cursor: pointer; clip-path: polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px); }
          .launcher span { color: #ffc94a; font-size: 17px; }
          .overlay { position: fixed; inset: 0; z-index: 99999; display: grid; place-items: center; padding: max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom)); background: #04171be0; color: #fff3d4; }
          .panel { display: flex; flex-direction: column; width: min(880px,100%); max-height: 92dvh; overflow: hidden; border: 1px solid #ffc94a; background: radial-gradient(ellipse at 90% 0%,#24616a 0,#0a3038 45%,#071f27 100%); box-shadow: 0 18px 70px #000b; clip-path: polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px); }
          .header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 20px 20px 14px; border-bottom: 1px solid #fff2d21f; }
          .eyebrow { margin: 0 0 5px; color: #ffc94a; font-size: 12px; font-weight: 800; }
          h2 { margin: 0; font-size: clamp(24px,6vw,36px); line-height: 1.15; }
          .intro { margin: 5px 0 0; color: #fff3d4c9; font-size: 14px; }
          .close { flex: 0 0 38px; width: 38px; height: 38px; border: 1px solid #fff4d44d; background: #062329; color: #fff3d4; font-size: 28px; line-height: 1; cursor: pointer; }
          .progress-box { margin: 14px 18px 10px; padding: 12px 14px; border: 1px solid #ffffff24; background: #041b21ad; }
          .progress-copy { display: flex; justify-content: space-between; gap: 10px; font-size: 15px; }
          .progress-copy span { color: #ffc94a; font-weight: 900; }
          .track { height: 10px; margin-top: 9px; overflow: hidden; background: #ffffff20; }
          .track span { display: block; height: 100%; background: linear-gradient(90deg,#54d4bd,#ffc94a); transition: width .25s; }
          .progress-box p { margin: 6px 0 0; color: #fff3d4c9; font-size: 12px; }
          .progress-box .hint { color: #b7d3ce; }
          .warning { margin: 0 18px 8px; color: #ffd28b; font-size: 13px; }
          .rewards { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; overflow-y: auto; padding: 5px 18px 18px; overscroll-behavior: contain; }
          .reward { display: flex; min-height: 90px; gap: 10px; padding: 9px; border: 1px solid #ffffff20; background: #071d23b5; opacity: .76; }
          .reward.unlocked { border-color: #58c8b36b; opacity: 1; }
          .reward.claimed-card { border-color: #ffc94a88; }
          .art { display: grid; flex: 0 0 62px; align-content: center; justify-items: center; gap: 3px; background: linear-gradient(145deg,#175c66,#0b3038 65%,#ffc94a33); color: #ffc94a; }
          .art span { font-size: 27px; font-weight: 900; line-height: 1; }
          .art small { color: #e9eee2; font-size: 9px; }
          .reward-info { min-width: 0; display: flex; flex: 1; flex-direction: column; align-items: flex-start; justify-content: center; gap: 3px; }
          .tier { margin: 0; color: #67cdbd; font-size: 10px; font-weight: 800; }
          h3 { margin: 0; font-size: 13px; line-height: 1.35; }
          .claim,.status { margin-top: 3px; border: 0; padding: 4px 8px; background: #ffc94a; color: #172a29; font: 800 11px system-ui,"Noto Sans Arabic",Tahoma,sans-serif; }
          .claim { cursor: pointer; }
          .status { background: #ffffff17; color: #fff3d4c9; }
          .status.claimed { background: #20594d; color: #b5f0d7; }
          button:focus-visible { outline: 2px solid #fff3d4; outline-offset: 2px; }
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
