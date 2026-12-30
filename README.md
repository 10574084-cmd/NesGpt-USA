# Mario GPT 1.0.0

Proyecto fanmade: una página web para cargar una ROM de NES desde el dispositivo y experimentar con cambios de memoria usando un asistente conectado a Groq.

## Publicación con GitHub Actions

El workflow \`.github/workflows/pages.yml\` publica el sitio en GitHub Pages cada vez que se actualiza la rama \`main\`, y también permite iniciarlo manualmente desde la pestaña Actions.

Si GitHub Pages todavía no está configurado, abre **Settings → Pages** y elige **GitHub Actions** como fuente de publicación.

Cuando el workflow termine, la URL aparecerá en **Settings → Pages** y en el resumen de la ejecución de Actions.

## Cómo usarlo

1. Abre la página publicada.
2. Selecciona tu propio archivo \`.nes\`. La ROM se carga desde el navegador y no se sube a este repositorio.
3. Pulsa **Iniciar juego** y espera a que aparezca el juego.
4. Introduce tu clave de Groq en el panel del asistente y escribe una instrucción.
5. También puedes probar los botones de efectos y usar Deshacer o Guardar punto.

## Groq y la clave de API

Este proyecto es estático y se publica en GitHub Pages. Por eso, la llamada a Groq se hace desde el navegador usando una clave que introduce cada visitante.

- La clave solo se mantiene en la memoria de la pestaña; el código no la guarda en localStorage ni la incluye en este repositorio.
- No escribas tu clave dentro de \`app.js\`, \`index.html\`, GitHub Actions ni en un commit.
- El sitio público no puede ocultar una clave que alguien escriba en el navegador: el propietario de la clave debe tratarla como privada y revocarla si cree que quedó expuesta.
- El modelo predeterminado es \`openai/gpt-oss-120b\`; el campo permite cambiarlo por otro modelo disponible en tu cuenta.

Para una versión pública que use una sola clave administrada por el proyecto se necesitaría un backend privado separado. GitHub Pages por sí solo no puede proteger secretos en el navegador.

## Base técnica

- **Emulador:** EmulatorJS 4.2.3, cargado desde su CDN.
- **Motor de efectos:** \`rtc-engine.js\` de [HTMLRTC](https://github.com/10574084-cmd/HTMLRTC), fijado al commit \`c9f0a5076f7320bc82fe36e5f2b5ae2b0053846e\`. Este proyecto solo lo consume; no modifica HTMLRTC.
- **Memoria:** el emulador entrega savestates mediante \`gameManager.getState()\` y recibe estados modificados mediante \`gameManager.loadState()\`.
- **IA:** endpoint compatible con OpenAI de Groq: \`https://api.groq.com/openai/v1/chat/completions\`.

## Límites de esta primera versión

Los efectos actuales son experimentales: cambian datos de gráficos, paletas, fondos/textos, sprites y valores encontrados en el estado NES. La detección depende del formato de savestate y de los datos que el núcleo tenga disponibles.

Los cambios precisos de física (gravedad, salto, velocidad), cámara y reasignación de controles todavía no están implementados. Los cambios de tiles pueden no funcionar en juegos que guardan los gráficos en CHR-ROM en lugar de CHR-RAM. La ROM de Super Mario Bros. no se incluye.

## Créditos

Proyecto Mario GPT fanmade. El código de emulación se carga desde EmulatorJS. El motor RTC se referencia desde HTMLRTC; consulta su repositorio y los archivos de licencia correspondientes para los avisos y atribuciones.
