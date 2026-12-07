/* ===== 主互動腳本：雙語切換、行事曆產生、劇情展開、信箱複製與進場動態 ===== */
(function () {
  "use strict";

  var DICT = window.SITE_I18N || {};
  var LOCALE_LOC = "國立臺灣大學外語教學暨資源中心視聽小劇場";
  var MAP_URL = "https://maps.app.goo.gl/MJgdTYegMP1pWLSr6";
  var SHOW_TIMES = {
    mat: ["20270522T063000Z", "20270522T084000Z", "20270522T143000", "20270522T164000"],
    eve: ["20270522T103000Z", "20270522T124000Z", "20270522T183000", "20270522T204000"]
  };

  var currentLang = null;

  function $$(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  function escapeIcs(text) {
    return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  }

  /* 依目前語系更新 Google 日曆連結與 .ics 下載內容 */
  function updateCalendarLinks(t) {
    $$(".cal-g, .cal-i").forEach(function (link) {
      var showKey = link.getAttribute("data-show");
      var times = SHOW_TIMES[showKey];
      var title = t[showKey === "mat" ? "evMat" : "evEve"];
      var desc = t[showKey === "mat" ? "evDescMat" : "evDescEve"] + "\n" + MAP_URL;

      if (link.classList.contains("cal-g")) {
        link.href =
          "https://calendar.google.com/calendar/render?action=TEMPLATE" +
          "&text=" + encodeURIComponent(title) +
          "&dates=" + times[2] + "/" + times[3] +
          "&ctz=Asia/Taipei" +
          "&details=" + encodeURIComponent(desc) +
          "&location=" + encodeURIComponent(LOCALE_LOC);
      } else {
        var ics = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//ntujpdrama31//links//ZH",
          "CALSCALE:GREGORIAN",
          "METHOD:PUBLISH",
          "BEGIN:VEVENT",
          "UID:ntujpdrama31-" + showKey + "-20270522@ntujpdrama31",
          "DTSTAMP:20261207T000000Z",
          "DTSTART:" + times[0],
          "DTEND:" + times[1],
          "SUMMARY:" + escapeIcs(title),
          "DESCRIPTION:" + escapeIcs(desc),
          "LOCATION:" + escapeIcs(LOCALE_LOC),
          "URL:" + MAP_URL,
          "BEGIN:VALARM",
          "TRIGGER:-P1D",
          "ACTION:DISPLAY",
          "DESCRIPTION:" + escapeIcs(title),
          "END:VALARM",
          "END:VEVENT",
          "END:VCALENDAR"
        ].join("\r\n");
        link.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics);
      }
    });
  }

  /* 套用指定語系並廣播 langchange 事件 */
  function applyLanguage(lang) {
    if (!DICT[lang]) lang = "zh-Hant";
    if (lang === currentLang) return;
    currentLang = lang;

    var t = DICT[lang];
    document.documentElement.lang = lang;
    document.title = t.pageTitle;

    var metaDesc = document.querySelector('meta[name="description"]');
    var ogTitle = document.querySelector('meta[property="og:title"]');
    var ogDesc = document.querySelector('meta[property="og:description"]');
    var ogLocale = document.querySelector('meta[property="og:locale"]');
    if (metaDesc) metaDesc.content = t.pageDesc;
    if (ogTitle) ogTitle.content = t.pageTitle;
    if (ogDesc) ogDesc.content = t.pageDesc;
    if (ogLocale) ogLocale.content = lang === "ja" ? "ja_JP" : "zh_TW";

    /* 更新一般文字與白名單 HTML 字串 */
    $$("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (t[key] === undefined) return;
      if (/Html$/.test(key)) el.innerHTML = t[key];
      else el.textContent = t[key];
    });

    /* 更新主視覺圖片 alt */
    $$("[data-i18n-alt]").forEach(function (img) {
      var key = img.getAttribute("data-i18n-alt");
      if (t[key]) img.alt = t[key];
    });

    /* 更新企劃書 PDF 語系連結 */
    $$("[data-href-ja]").forEach(function (a) {
      var target = a.getAttribute("data-href-" + lang);
      if (target) a.href = target;
    });

    /* 更新語系切換按鈕狀態 */
    $$(".lang-btn[data-lang]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-lang") === lang ? "true" : "false");
    });

    updateCalendarLinks(t);
    try { localStorage.setItem("lang", lang); } catch (e) {}

    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang: lang } }));
  }

  /* 初始化語系（網址參數 > localStorage > 瀏覽器預設） */
  function initLanguage() {
    $$(".lang-btn[data-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyLanguage(btn.getAttribute("data-lang"));
      });
    });

    var queryMatch = /[?&]lang=([^&#]*)/.exec(location.search);
    var queryLang = queryMatch ? queryMatch[1] : null;
    var saved = null;
    try { saved = localStorage.getItem("lang"); } catch (e) {}
    var browserJa = (navigator.language || "").toLowerCase().indexOf("ja") === 0;
    var initial = queryLang === "ja" ? "ja" : queryLang === "zh" ? "zh-Hant" : saved || (browserJa ? "ja" : "zh-Hant");
    applyLanguage(initial);
  }

  /* 整合式「加入行事曆」選單控制（支援點擊外部與 Esc 關閉） */
  function initCalendarPopover() {
    var wrap = document.getElementById("cal-wrap");
    var trigger = document.getElementById("cal-trigger");
    var panel = document.getElementById("cal-panel");
    if (!wrap || !trigger || !panel) return;

    function setOpen(open) {
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
      panel.hidden = !open;
    }

    trigger.addEventListener("click", function () {
      setOpen(panel.hidden);
    });

    document.addEventListener("click", function (e) {
      if (!panel.hidden && !wrap.contains(e.target)) {
        setOpen(false);
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) {
        setOpen(false);
        trigger.focus();
      }
    });
  }

  /* 手機端劇情折疊切換（桌機端透過 CSS 直接全文展開） */
  function initStoryToggle() {
    var content = document.getElementById("story-content");
    var toggle = document.getElementById("story-toggle");
    if (!content || !toggle) return;

    content.classList.add("is-folded");

    function syncLabel() {
      var expanded = toggle.getAttribute("aria-expanded") === "true";
      var t = DICT[currentLang || "zh-Hant"];
      var span = toggle.querySelector("span");
      if (span && t) {
        span.textContent = expanded ? t.storyLess : t.storyMore;
      }
    }

    toggle.addEventListener("click", function () {
      var nextExpanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", nextExpanded ? "true" : "false");
      content.classList.toggle("is-folded", !nextExpanded);
      syncLabel();
    });

    document.addEventListener("langchange", syncLabel);
    syncLabel();
  }

  /* 一鍵複製信箱（含退路與高亮度視覺回饋） */
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }

  function initCopyButtons() {
    $$(".copy-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy");
        var label = btn.querySelector("span");
        var row = document.getElementById("email-row");
        var status = document.getElementById("copy-status");

        function onCopied() {
          var t = DICT[currentLang || "zh-Hant"];
          if (label) label.textContent = t.copied;
          btn.classList.add("is-done");
          if (status) status.textContent = t.copied + " " + text;

          if (row) {
            row.classList.remove("is-copied");
            void row.offsetWidth;
            row.classList.add("is-copied");
          }

          clearTimeout(btn._resetTimer);
          btn._resetTimer = setTimeout(function () {
            var latest = DICT[currentLang || "zh-Hant"];
            if (label) label.textContent = latest.copy;
            btn.classList.remove("is-done");
          }, 1800);
        }

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(onCopied, function () {
            if (fallbackCopy(text)) onCopied();
          });
        } else if (fallbackCopy(text)) {
          onCopied();
        }
      });
    });

    var emailRow = document.getElementById("email-row");
    if (emailRow) {
      emailRow.addEventListener("animationend", function () {
        emailRow.classList.remove("is-copied");
      });
    }
  }

  /* 輕量捲動進場（尊重 prefers-reduced-motion） */
  function initScrollReveal() {
    var targets = $$(".reveal");
    if (!targets.length) return;

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      targets.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: "0px 0px 120px 0px" });

    targets.forEach(function (el) { observer.observe(el); });
  }

  /* Google Analytics 4 點擊事件追蹤 */
  function initAnalytics() {
    function track(name, params) {
      try { if (window.gtag) window.gtag("event", name, params); } catch (e) {}
    }

    document.addEventListener("click", function (e) {
      var target = e.target;
      if (!target || !target.closest) return;
      var lang = document.documentElement.lang;

      var el;
      if ((el = target.closest(".list-link, .btn-secondary"))) {
        var nameEl = el.querySelector(".link-name");
        track("link_click", {
          link_name: nameEl ? nameEl.textContent.trim() : el.textContent.trim(),
          link_url: el.href,
          site_lang: lang
        });
      } else if ((el = target.closest(".cal-g, .cal-i"))) {
        track("add_to_calendar", {
          show: el.getAttribute("data-show"),
          method: el.classList.contains("cal-g") ? "google" : "ics",
          site_lang: lang
        });
      } else if ((el = target.closest(".btn-text"))) {
        track("map_click", { site_lang: lang });
      } else if ((el = target.closest(".copy-btn"))) {
        track("copy_contact", { item: "email_1", site_lang: lang });
      } else if ((el = target.closest(".lang-btn[data-lang]"))) {
        track("switch_language", { language: el.getAttribute("data-lang") });
      } else if ((el = target.closest(".story-toggle"))) {
        if (el.getAttribute("aria-expanded") === "true") {
          track("open_synopsis", { site_lang: lang });
        }
      }
    }, true);
  }

  initLanguage();
  initCalendarPopover();
  initStoryToggle();
  initCopyButtons();
  initScrollReveal();
  initAnalytics();
})();
