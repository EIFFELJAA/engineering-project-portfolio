# AI Meter Reader: ESP32-S3-CAM firmware

Firmware for a two-mode prototype built as an MCE242 course project at KMUTT:

- **Resistor mode (offline):** the user picks the colour bands of a 4- or 5-band resistor on a web page served by the board, and the ESP32-S3 calculates the resistance and tolerance.
- **Gauge mode (cloud):** the OV5640 camera photographs a 0–600 bar pressure gauge, the image is sent to the Gemini API, and the reply (value, colour zone, status) is shown on the OLED, sent to Telegram and announced through a speaker. Analysis runs on demand or automatically every 30 s.

[Portfolio write-up](https://eiffeljaa.github.io/engineering-project-portfolio/#gauge-reader) ·
[Demo video](https://youtu.be/fDfO5gYfs7E?si=2m7p-_Mqk96DDUod) ·
[Project report (PDF)](../../docs/assets/mce242/ai-meter-reader-report.pdf)

<img src="../../docs/assets/mce242/prototype-front-new.png" alt="ESP32-S3-CAM prototype with OLED display, camera and speaker" width="420">

## Contents

- [Hardware and pin map](#hardware-and-pin-map)
- [Program flow](#program-flow)
- [Web interface](#web-interface)
- [Resistor calculation](#resistor-calculation)
- [Gauge analysis](#gauge-analysis)
- [Outputs](#outputs)
- [Building and flashing](#building-and-flashing)
- [Notes and limitations](#notes-and-limitations)

## Hardware and pin map

| Part | Interface | Pins (GPIO) |
|---|---|---|
| ESP32-S3-CAM | — | — |
| OV5640 camera | DVP + SCCB | XCLK 15, SIOD 4, SIOC 5, D7–D0 (Y9–Y2) 16, 17, 18, 12, 10, 8, 9, 11, VSYNC 6, HREF 7, PCLK 13; PWDN and RESET not used |
| SSD1306 OLED, 128×64 | I2C, address `0x3C` | SDA 1, SCL 2 |
| MAX98357A I2S amplifier + speaker | I2S | BCLK 39, LRC 40, DOUT 41 |
| Power | USB-C | — |

Camera settings in `setupCamera()`: JPEG, VGA, quality 10, XCLK 20 MHz, two frame buffers in PSRAM, grab mode `CAMERA_GRAB_LATEST`.

## Program flow

![Firmware flowchart: main loop, web request handling and gauge analysis](../../docs/assets/mce242/firmware-flowchart.svg)

[Open the flowchart full size](../../docs/assets/mce242/firmware-flowchart.svg)

**Start-up (`setup()`):** speaker (I2S), OLED and camera are initialised, then the board connects to Wi-Fi (retrying every 500 ms), makes one HTTPS test request, shows its address on the OLED, plays the start-up sound, sends a Telegram message with the address and starts the web server on port 80.

**Main loop (`loop()`):** handle web requests, sound the danger alarm beep if it is active, and run a gauge analysis when auto mode is on and 30 s (`GAUGE_INTERVAL`) have passed since the last one. The first analysis after Start Auto runs on the next loop.

## Web interface

Open the address shown on the OLED (also sent to Telegram) in a browser, for example on a phone.

| Route | What it does |
|---|---|
| `/` | Home page. Turns auto mode and the danger alarm off. |
| `/resistor` | Resistor form. Turns auto mode and the alarm off, plays the resistor-mode sound. |
| `/calc4`, `/calc5` | Calculate a 4-band or 5-band resistor from the form values. |
| `/gauge` | Gauge page with the last result and the auto-monitor state. Plays the gauge-mode sound. |
| `/gauge_preview` | Page showing one camera frame, for aiming the camera. |
| `/jpg` | Captures one JPEG frame (used by the preview page). |
| `/gauge_analyze` | Runs one gauge analysis, then shows the gauge page. |
| `/gauge_start` | Auto mode on (every 30 s); alarm off. |
| `/gauge_stop` | Auto mode off; alarm off. |

## Resistor calculation

Calculated on the ESP32 with no camera or network use:

```
4-band: R = (10·b1 + b2) × multiplier
5-band: R = (100·b1 + 10·b2 + b3) × multiplier
```

| Band | Options in the form |
|---|---|
| Digits | Black 0 to White 9 |
| Multiplier | Black ×1 to Violet ×10M, Gold ×0.1, Silver ×0.01 |
| Tolerance | Brown ±1%, Red ±2%, Green ±0.5%, Blue ±0.25%, Violet ±0.1%, Gold ±5%, Silver ±10% |

The result is formatted in Ω, kΩ or MΩ and shown on the OLED and the web page, followed by the "complete" sound.

## Gauge analysis

`analyzeGaugeOnce()` does the following:

1. Grabs and discards three frames, 200 ms apart, so the analysis uses a fresh image.
2. Captures a frame. If the capture fails, the result is set to `STATUS: ERROR`.
3. Encodes the JPEG as Base64 and sends it with a text prompt to `gemini-2.5-flash` (`generateContent`) over HTTPS, with a 30 s timeout.
4. If the HTTP code is not 200, the JSON cannot be parsed, or the reply has no text, the result is set to `STATUS: ERROR`.
5. Reads the `VALUE`, `COLOR` and `STATUS` lines from the reply text, then updates the outputs.

The firmware does not calculate the status itself. The zone rules are given to the model in the prompt:

| Zone | Range in the prompt | Status |
|---|---|---|
| Green | 0 to 300 bar | SAFE |
| Yellow | above 300, below 500 bar | WARNING |
| Red | 500 bar and above | DANGER |

The prompt also tells the model to choose the higher-risk zone when the needle is very close to a boundary, to round to the nearest 10 bar, and to reply in this format:

```
VALUE: <number> bar
COLOR: GREEN or YELLOW or RED
STATUS: SAFE or WARNING or DANGER
CONFIDENCE: HIGH or MEDIUM or LOW
DETAIL: <short explanation>
```

## Outputs

After every analysis, including failed ones, the result goes to the OLED and to Telegram (value, colour, status and the raw reply). The sound depends on the status:

| Status (or colour) | Sound | Danger alarm |
|---|---|---|
| DANGER (or RED) | `GaugeDanger` | On: two-tone beep (2.2 kHz, then 1.8 kHz) whenever 0.9 s has passed since the last beep |
| WARNING (or YELLOW) | `GaugeHigh` | Off |
| SAFE (or GREEN) | `GaugeSafe` | Off |
| ERROR | none | unchanged |

## Building and flashing

**Libraries** (Arduino IDE):

- ArduinoJson (the code uses `DynamicJsonDocument`, the ArduinoJson 6 API)
- Adafruit GFX Library
- Adafruit SSD1306
- From the ESP32 Arduino core: `esp_camera`, `WiFi`, `WebServer`, `HTTPClient`, `WiFiClientSecure`, `base64`, `driver/i2s`

**Steps:**

1. Copy `secrets.example.h` to `secrets.h` and fill in your Wi-Fi SSID and password, Gemini API key, Telegram bot token and Telegram chat ID.
2. Add the audio headers referenced by the sketch: `Start.h`, `Resistormode.h`, `Gaugemode.h`, `Resistorcomplete.h`, `GaugeSafe.h`, `GaugeHigh.h`, `GaugeDanger.h`. They are not in this repository. `playWav()` expects 24 kHz, 16-bit mono WAV data with a 44-byte header.
3. Open `ai_meter_reader.ino`, select the matching ESP32-S3 board configuration with PSRAM enabled (the camera frame buffers are placed in PSRAM), and upload.
4. Open the Serial Monitor at 115200 baud to see the board address, HTTP codes and Gemini replies.

## Notes and limitations

- HTTPS connections to Gemini, Telegram and the start-up test use `setInsecure()`, so server certificates are not verified.
- The Gemini API key is sent as a URL query parameter.
- The board waits in a loop until Wi-Fi connects; there is no timeout.
- If the camera fails to initialise, the error code is shown on the OLED and the program stops there.

## Files

```
ai-meter-reader/
├── ai_meter_reader.ino    firmware
├── secrets.example.h      template for secrets.h
└── README.md
```

## Security

The public source contains no Wi-Fi passwords, API keys, Telegram tokens or chat IDs. `secrets.h` is excluded by the repository `.gitignore`; do not commit it.
