"use strict";

(function () {
  const $ = (id) => document.getElementById(id);
  const DATA_URL = "https://cdn.emulatorjs.org/4.2.3/data/";
  const state = {
    rom: null,
    booting: false,
    ready: false,
    history: [],
    checkpoint: null,
    conversation: [],
    busy: false
  };

  function status(message, kind) {
    $("overallStatus").textContent = message;
    $("overallStatus").dataset.kind = kind || "normal";
    $("gameStatus").textContent = message;
  }

  function addMessage(who, message) {
    const item = document.createElement("article");
    item.className = "message " + (who === "Tú" ? "message-user" : "message-ai");
    const label = document.createElement("span");
    label.className = "message-label";
    label.textContent = who;
    const body = document.createElement("p");
    body.textContent = message;
    item.append(label, body);
    $("chatLog").appendChild(item);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
  }

  function manager() {
    return window.EJS_emulator && window.EJS_emulator.gameManager;
  }

  function currentFrame() {
    const gm = manager();
    return gm && typeof gm.getFrameNum === "function" ? gm.getFrameNum() : 0;
  }

  function readState() {
    const gm = manager();
    if (!gm || typeof gm.getState !== "function") {
      throw new Error("El emulador todavía no ofrece un estado de memoria.");
    }
    const raw = gm.getState();
    if (!raw || typeof raw.length !== "number" || raw.length < 32) {
      throw new Error("El estado del juego todavía está vacío.");
    }
    return new Uint8Array(raw).slice();
  }

  function loadState(snapshot) {
    const gm = manager();
    if (!gm || typeof gm.loadState !== "function") {
      throw new Error("No se encontró la función para restaurar el estado.");
    }
    gm.loadState(snapshot.slice());
  }

  function remember(snapshot) {
    state.history.push(snapshot.slice());
    if (state.history.length > 5) state.history.shift();
  }

  function undo() {
    if (!state.ready) throw new Error("Primero inicia el juego.");
    const previous = state.history.pop();
    if (!previous) throw new Error("Todavía no hay cambios que deshacer.");
    loadState(previous);
    status("Último cambio deshecho.", "success");
    return "Deshice el último cambio.";
  }

  function saveCheckpoint() {
    if (!state.ready) throw new Error("Primero inicia el juego.");
    state.checkpoint = readState();
    status("Punto de guardado creado.", "success");
    return "Guardé un punto de restauración.";
  }

  function restoreCheckpoint() {
    if (!state.ready) throw new Error("Primero inicia el juego.");
    if (!state.checkpoint) throw new Error("Todavía no has creado un punto de guardado.");
    remember(readState());
    loadState(state.checkpoint);
    status("Punto de restauración cargado.", "success");
    return "Restauré el punto de guardado.";
  }

  function runNesEffect(mode, intensity, strength) {
    if (!state.ready) throw new Error("Primero carga una ROM y espera a que el juego inicie.");
    if (typeof RTC === "undefined") throw new Error("No se pudo cargar el motor de memoria de HTMLRTC.");
    const allowedModes = ["tiles", "palettes", "maps", "sprites", "numbers", "all"];
    const allowedStrengths = ["soft", "medium", "wild"];
    if (!allowedModes.includes(mode)) throw new Error("Ese tipo de cambio no está permitido.");
    if (!allowedStrengths.includes(strength)) strength = "soft";
    intensity = Math.max(1, Math.min(3, Math.round(Number(intensity) || 1)));

    const snapshot = readState();
    const domains = RTC.memoryMap(snapshot, "nes");
    if (!domains || !domains.length) {
      throw new Error("No pude reconocer los dominios NES de este estado. Comprueba que el juego ya esté dentro de una partida.");
    }

    const options = {
      engine: "nesfx",
      fxMode: mode,
      fxStrength: strength,
      intensity: intensity,
      chrLive: false
    };
    const frame = currentFrame();
    const layer = RTC.generate(snapshot, options);
    if (!layer || !layer.length) throw new Error("No encontré datos compatibles para ese cambio en este momento.");
    const active = RTC.activate(snapshot, layer, frame);
    const result = RTC.step(snapshot, active, frame);
    if (!result.changed) throw new Error("El motor no encontró bytes que pudiera cambiar.");
    remember(readState());
    loadState(snapshot);
    status("Cambio aplicado: " + mode + " · intensidad " + intensity + ".", "success");
    return "Apliqué un cambio de " + mode + " con intensidad " + intensity + ".";
  }

  function startGame() {
    if (!state.rom || state.booting) return;
    state.booting = true;
    state.ready = false;
    state.history = [];
    state.checkpoint = null;
    $("loadGame").disabled = true;
    $("romInput").disabled = true;
    $("game").innerHTML = "";
    status("Iniciando EmulatorJS…", "loading");

    window.EJS_player = "#game";
    window.EJS_core = "nes";
    window.EJS_gameUrl = state.rom;
    window.EJS_gameName = state.rom.name.replace(/\.[^.]+$/, "");
    window.EJS_language = "es-ES";
    window.EJS_startOnLoaded = true;
    window.EJS_pathtodata = DATA_URL;
    window.EJS_onGameStart = function () {
      window.setTimeout(function () {
        try {
          const snapshot = readState();
          const domains = RTC.memoryMap(snapshot, "nes") || [];
          state.ready = true;
          state.booting = false;
          state.checkpoint = snapshot.slice();
          $("loadGame").disabled = false;
          $("romInput").disabled = false;
          $("gameName").textContent = state.rom ? state.rom.name : "Super Mario Bros.";
          $("memoryInfo").textContent = domains.length
            ? "Memoria detectada: " + domains.map((d) => d.id).join(", ")
            : "Emulador iniciado; los dominios se detectarán al avanzar.";
          $("savePoint").disabled = false;
          $("restorePoint").disabled = false;
          $("undo").disabled = false;
          document.querySelectorAll("[data-mode]").forEach((button) => button.disabled = false);
          status("Juego listo. Ya puedes hablar con Mario GPT.", "success");
        } catch (error) {
          state.booting = false;
          $("loadGame").disabled = false;
          $("romInput").disabled = false;
          status(error.message || "El juego inició, pero no pude leer su memoria.", "warning");
        }
      }, 900);
    };

    const loader = document.createElement("script");
    loader.src = DATA_URL + "loader.js";
    loader.async = true;
    loader.onerror = function () {
      state.booting = false;
      $("loadGame").disabled = false;
      $("romInput").disabled = false;
      status("No se pudo descargar EmulatorJS. Revisa la conexión y vuelve a intentar.", "error");
    };
    document.body.appendChild(loader);
  }

  function parseModelOutput(raw) {
    try {
      return JSON.parse(raw);
    } catch (_) {
      const first = raw.indexOf("{");
      const last = raw.lastIndexOf("}");
      if (first >= 0 && last > first) {
        return JSON.parse(raw.slice(first, last + 1));
      }
      return { reply: raw, actions: [] };
    }
  }

  function cleanAction(action) {
    if (!action || typeof action !== "object") return null;
    if (action.type === "undo") return { type: "undo" };
    if (action.type === "save_checkpoint") return { type: "save_checkpoint" };
    if (action.type === "load_checkpoint") return { type: "load_checkpoint" };
    if (action.type === "nes_effect") {
      const modes = ["tiles", "palettes", "maps", "sprites", "numbers", "all"];
      const strengths = ["soft", "medium", "wild"];
      if (!modes.includes(action.mode)) return null;
      return {
        type: "nes_effect",
        mode: action.mode,
        intensity: Math.max(1, Math.min(3, Math.round(Number(action.intensity) || 1))),
        strength: strengths.includes(action.strength) ? action.strength : "soft"
      };
    }
    return null;
  }

  function executeAction(action) {
    if (action.type === "undo") return undo();
    if (action.type === "save_checkpoint") return saveCheckpoint();
    if (action.type === "load_checkpoint") return restoreCheckpoint();
    if (action.type === "nes_effect") return runNesEffect(action.mode, action.intensity, action.strength);
    return "Acción ignorada.";
  }

  function systemPrompt() {
    return [
      "Eres Mario GPT, un asistente que controla de forma limitada una sesión de Super Mario Bros. de NES.",
      "Devuelve SOLO un objeto JSON válido con esta forma: {\"reply\":\"mensaje breve en español\",\"actions\":[]}.",
      "Acciones disponibles:",
      "{\"type\":\"nes_effect\",\"mode\":\"tiles|palettes|maps|sprites|numbers|all\",\"intensity\":1-3,\"strength\":\"soft|medium|wild\"}",
      "{\"type\":\"undo\"}, {\"type\":\"save_checkpoint\"}, {\"type\":\"load_checkpoint\"}.",
      "Máximo 2 acciones por respuesta. Nunca generes código, JavaScript, HTML, comandos, URL ni acciones fuera de esta lista.",
      "Los efectos NES disponibles hacen cambios experimentales en memoria: tiles, paletas, fondos/textos, sprites y valores. No son cambios semánticos precisos.",
      "No afirmes que puedes cambiar exactamente la física, la altura del salto, la gravedad, la velocidad, la cámara o los controles: esas funciones todavía no están implementadas. En esos casos explica la limitación y devuelve actions vacía.",
      "Los efectos pueden producir glitches o congelar el emulador. Mantén intensidad baja y recomienda usar Deshacer o recargar la página si el juego deja de responder.",
      "Si el usuario solo conversa o pregunta algo, responde sin acciones."
    ].join("\n");
  }

  async function askAI() {
    const prompt = $("prompt").value.trim();
    const key = $("apiKey").value.trim();
    const model = $("model").value.trim() || "openai/gpt-oss-120b";
    if (!prompt || state.busy) return;
    if (!key) {
      addMessage("Mario GPT", "Primero introduce tu clave de Groq. No la pegues en el repositorio.");
      return;
    }

    state.busy = true;
    $("sendPrompt").disabled = true;
    $("prompt").disabled = true;
    addMessage("Tú", prompt);
    $("prompt").value = "";
    state.conversation.push({ role: "user", content: prompt });
    status("Mario GPT está pensando…", "loading");

    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + key,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: model,
          messages: [{ role: "system", content: systemPrompt() }].concat(state.conversation.slice(-8)),
          max_completion_tokens: 600,
          response_format: { type: "json_object" }
        })
      });
      const data = await response.json();
      if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq devolvió un error HTTP " + response.status + ".";
        throw new Error(message);
      }

      const raw = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";
      const result = parseModelOutput(typeof raw === "string" ? raw : "");
      const reply = typeof result.reply === "string" ? result.reply : "No recibí una respuesta de texto.";
      addMessage("Mario GPT", reply);
      const actions = Array.isArray(result.actions) ? result.actions.slice(0, 2).map(cleanAction).filter(Boolean) : [];
      const outcomes = [];
      for (const action of actions) {
        try {
          outcomes.push(executeAction(action));
        } catch (error) {
          outcomes.push("No pude aplicar el cambio: " + (error.message || "error desconocido"));
        }
      }
      if (outcomes.length) addMessage("Sistema", outcomes.join(" "));
      state.conversation.push({ role: "assistant", content: JSON.stringify({ reply: reply, actions: actions }) });
      state.conversation = state.conversation.slice(-10);
      if (!state.ready) status("Respuesta recibida. Carga el juego para aplicar cambios.", "warning");
      else status("Listo.", "success");
    } catch (error) {
      addMessage("Mario GPT", "No pude completar la petición: " + (error.message || "error de conexión"));
      status("Error al conectar con Groq.", "error");
    } finally {
      state.busy = false;
      $("sendPrompt").disabled = false;
      $("prompt").disabled = false;
      $("prompt").focus();
    }
  }

  $("romInput").addEventListener("change", function () {
    state.rom = this.files && this.files[0] ? this.files[0] : null;
    $("loadGame").disabled = !state.rom || state.booting;
    $("selectedRom").textContent = state.rom ? state.rom.name : "Ninguna ROM seleccionada";
    if (state.rom && !/\.nes$/i.test(state.rom.name)) {
      $("selectedRom").textContent = "Selecciona un archivo .nes.";
      $("loadGame").disabled = true;
      state.rom = null;
    }
  });

  $("loadGame").addEventListener("click", startGame);
  $("resetPage").addEventListener("click", function () {
    if (window.confirm("¿Recargar Mario GPT? El progreso no guardado se perderá.")) window.location.reload();
  });
  $("undo").addEventListener("click", function () {
    try { addMessage("Sistema", undo()); } catch (error) { status(error.message, "warning"); }
  });
  $("savePoint").addEventListener("click", function () {
    try { addMessage("Sistema", saveCheckpoint()); } catch (error) { status(error.message, "warning"); }
  });
  $("restorePoint").addEventListener("click", function () {
    try { addMessage("Sistema", restoreCheckpoint()); } catch (error) { status(error.message, "warning"); }
  });
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.disabled = true;
    button.addEventListener("click", function () {
      try {
        const text = runNesEffect(this.dataset.mode, 1, "soft");
        addMessage("Sistema", text);
      } catch (error) {
        status(error.message || "No se pudo aplicar el efecto.", "warning");
      }
    });
  });
  $("sendPrompt").addEventListener("click", askAI);
  $("prompt").addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      askAI();
    }
  });
  $("clearChat").addEventListener("click", function () {
    state.conversation = [];
    $("chatLog").innerHTML = "";
    addMessage("Mario GPT", "Chat limpio. ¿Qué quieres probar en el juego?");
  });

  $("savePoint").disabled = true;
  $("restorePoint").disabled = true;
  $("undo").disabled = true;
  addMessage("Mario GPT", "¡Listo! Carga tu ROM de NES y conecta Groq para empezar. En esta primera versión puedo aplicar efectos experimentales de memoria; los cambios precisos de física llegarán después.");
})();
