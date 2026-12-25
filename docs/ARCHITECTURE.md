# How PicoCam works

This page explains what happens inside the camera: which part does what, how a picture becomes an alert, and what happens when
something goes wrong. You do not need it to use the camera. It helps if you want to extend it, or simply like to know.

**On this page:** [The big picture](#the-big-picture) · [Inside the camera](#inside-the-camera) · [The life of a picture](#the-life-of-a-picture) ·
[From detection to alert](#from-detection-to-alert) · [Starting, crashing, updating](#starting-crashing-updating) ·
[How the board is used](#how-the-board-is-used) · [Where files live](#where-files-live) · [The source code](#the-source-code)

---

## The big picture

One small program, `picocam`, runs on the board and does everything a camera needs. Everything connected with a dotted line is optional.

```mermaid
flowchart LR
    subgraph board["Luckfox Pico board"]
        sensor["Camera module"] --> pico["picocam<br/>one program, about 9 MB of RAM"]
        pico --> sd[("SD card<br/>recordings, event pictures")]
        pico --> gpio["Relay or lamp<br/>(GPIO pin)"]
    end
    pico -->|web page| you["Your browser or phone"]
    pico -->|RTSP, ONVIF| nvr["NVR, Frigate, VLC"]
    pico -->|MQTT, webhook, Telegram,<br/>email, FTP| apps["Home Assistant<br/>and your own programs"]
    pico -.->|RTSP, one connection| relay["Relay (MediaMTX)<br/>WebRTC, QUIC, HLS"]
    pico -.->|events and pictures| server["EdgeAI server<br/>many cameras, one dashboard"]
    door["Door contact, script,<br/>another device"] -.->|external trigger| pico
    relay -.-> many["Many viewers"]
    server -.-> many
```

The relay is explained in [Watching with many people](RELAY.md), external triggers in [Rules and automation](AUTOMATION.md).

## Inside the camera

`picocam` is a single C++ program. One thread, the *event loop*, talks to the network and must never wait for anything. Slow work
runs in threads of its own, so a sluggish mail server cannot make your live view stutter.

```mermaid
flowchart TB
    subgraph media["Video"]
        isp["ISP control<br/>exposure, day and night"]
        enc["Encoders<br/>main and sub stream"]
        osd["On-screen text<br/>privacy masks"]
    end
    subgraph brain["Deciding"]
        ai["AI thread<br/>models, tracker, rules"]
        motion["Motion detection"]
        events["Events<br/>pictures and history"]
    end
    subgraph out["Reaching you"]
        loop["Event loop<br/>web, live view, RTSP, ONVIF"]
        rec["Recorder"]
        deliver["Delivery, 3 workers<br/>one queue per target"]
    end
    cfg[("config.json<br/>checked before it is applied")]
    isp --> enc
    osd --> enc
    enc --> loop
    enc --> rec
    isp -->|sub-stream pictures| ai
    isp -->|sub-stream pictures| motion
    ai --> events
    motion --> events
    events --> rec
    events --> deliver
    events --> loop
    cfg -.-> media
    cfg -.-> brain
    cfg -.-> out
```

Every setting follows the same road: the web page sends it, a *validator* refuses impossible values, it is written to flash in one
step (a power cut leaves either the old or the new file, never half of one), and an *applier* changes the running camera.

## The life of a picture

The chip has dedicated hardware for almost every step, so the processor mostly directs traffic.

```mermaid
flowchart LR
    s["Sensor"] --> i["ISP<br/>colour, noise, exposure"]
    i --> m["Main stream<br/>up to the sensor size"]
    i --> u["Sub stream<br/>960 x 540 by default"]
    m --> h1["Hardware encoder"]
    u --> h2["Hardware encoder"]
    h1 --> r["SD card, NVR"]
    h2 --> l["Browser, phone"]
    u --> g["RGA<br/>resizes for the AI"]
    g --> n["NPU<br/>runs the models"]
    n --> t["Tracker<br/>same object, same number"]
    t --> ru["Rules"]
    t -->|boxes, drawn by the browser| l
```

- The AI looks at the **sub stream**. For small or distant objects raise its resolution, or set a *detection area*.
- Boxes are sent beside the video and drawn by your browser. Recordings of the main stream always stay clean; for the sub stream you can
  switch on *Burn AI boxes* if another player should show them.
- If the pipeline does not fit into media memory, the video keeps running and the AI page says what to lower.

### The AI pipeline

You can combine models like building blocks. Two independent paths look at the same picture:

```mermaid
flowchart TB
    f["Picture"] --> d["Detector (optional)<br/>finds objects"]
    f --> sc["Whole-picture models, up to 4<br/>gate open? lamp red? shelf empty?"]
    d --> tr["Tracker"]
    tr --> st1["Stage: find a part<br/>for example the number plate"]
    st1 --> st2["then: read it"]
    tr --> st3["Stage: classify<br/>helmet, colour, uniform"]
    tr --> st4["Stage: recognise a face"]
    st2 --> at["Attributes of the object<br/>plate_text, helmet, identity"]
    st3 --> at
    st4 --> at
    sc --> state["States<br/>gate = open"]
    at --> rules["Rules"]
    state --> rules
```

[AI models](MODELS.md) shows how to add your own.

## From detection to alert

```mermaid
sequenceDiagram
    participant R as Rule, motion or trigger
    participant E as Events
    participant S as Recorder
    participant Q as Queue on flash
    participant T as Your target
    R->>E: something happened
    E->>E: take pictures, save the event
    E->>S: record (in "On events" mode)
    E->>Q: one entry per target
    Q->>T: send
    alt no answer
        T--xQ: network down
        Q->>Q: wait longer after each try, up to 5 minutes
        Q->>T: again, for up to 24 hours, even after a reboot
    end
    T-->>Q: received, entry deleted
```

- Every target has its **own** queue. A dead mail server does not hold up the others.
- The relay output (GPIO) comes first and never waits for the network.
- A retry carries the same event id, so a receiver can recognise a repeat. The EdgeAI server does this by itself.

## Starting, crashing, updating

A small supervisor script starts `picocam` and watches it. A hardware watchdog restarts the board if everything hangs.

```mermaid
stateDiagram-v2
    [*] --> Starting
    Starting --> Running
    Running --> Accepted: 2 minutes without a crash, the update is kept
    Accepted --> KnownGood: 10 minutes, the settings are saved as last good
    Running --> Crashed
    Crashed --> Starting: start again
    Crashed --> OldSettings: 3 quick crashes in a row
    OldSettings --> Starting: with the last good settings
    Crashed --> OldVersion: 5 quick crashes after an update
    OldVersion --> Starting: with the previous version
```

So a bad update or a bad setting repairs itself. A wrong network address does too: the old one comes back after 60 seconds unless you
confirm the new one.

## How the board is used

| Part of the chip | Used for | How to get more out of it |
|---|---|---|
| **ISP** | Colour, noise, exposure; *Smart Exposure* on top | Pick the right *Scene* on the Image page |
| **Hardware encoder** | Two H.264/H.265 streams and all JPEG pictures | H.265 needs about half the space on the card |
| **NPU** | All AI models | *Models > Benchmark* measures yours; a smaller model often sees more because it runs more often |
| **RGA** | Resizing pictures for the AI, which spares the processor | Leave *Preprocess* on Auto; the AI page shows what is used |
| **CPU** | Network, rules, reading the results | Lower the AI rate, or run the AI *only when something moves* |
| **Media memory** | Shared by camera, encoders and AI | *System > Performance*; the size depends on the board ([Boards](BOARDS.md#media-memory-cma)) |
| **GPIO** | IR-cut filter, IR lamp, relay outputs | *Image > Day and night*, *Integrations > GPIO* |
| **Watchdog** | Restarts a frozen board | Leave it on (*System > Security*) |
| **SD card** | Recordings, event pictures, on some boards the system | Record on events: much less wear |

**Three habits that keep a small board fast:** let phones and browsers watch the *sub* stream; run the AI only as often as you need
(5 pictures a second is a good start for people walking); and use a relay when more than a handful of people watch.

## Where files live

| Path | What | Survives an update? |
|---|---|---|
| `/oem/picocam` | The program, web page, bundled models | Replaced; the old one stays as `/oem/picocam.prev` |
| `/userdata/picocam/config.json` | Your settings (`config.json.good` is the last set that ran well) | Yes |
| `/userdata/picocam/users.json` | Accounts and API keys, protected but not encrypted: treat backups of it as secret | Yes |
| `/userdata/picocam/models`, `plugins` | What you uploaded | Yes |
| `/mnt/sdcard` | Recordings and event pictures | Yes |
| `/tmp/picocam.log` | The log, in RAM so that it does not wear the flash | No |

## The source code

```mermaid
flowchart LR
    repo["luckfox-picocam"] --> p["picocam/"]
    repo --> d["docs/"]
    repo --> m["models/, ocr/<br/>train and convert models"]
    repo --> r["relay/<br/>MediaMTX settings"]
    repo --> s["server/, web/<br/>EdgeAI server and dashboard"]
    p --> fw["firmware/src"]
    p --> w["web/<br/>the camera's web page"]
    p --> b["board/<br/>install, service, doctor"]
    p --> t["tools/<br/>deploy, package"]
    p --> sdk["sdk/<br/>write a decoder plugin"]
    fw --> core["core<br/>settings, log, board detection"]
    fw --> media["media<br/>camera, encoders, MP4"]
    fw --> ai["ai<br/>models, tracker, rules, motion"]
    fw --> net["net<br/>HTTP, RTSP, ONVIF, MQTT, TLS"]
    fw --> app["app<br/>API, events, delivery, storage, users"]
```

| You want to... | Look at |
|---|---|
| add a setting | defaults in `core/config.cc`, a validator where it is used, a field in `picocam/web/src/pages` |
| add a rule type | `eval_rules` in `ai/engine.cc`, `RULE_TYPES` in `web/src/pages/ai.tsx` |
| add a delivery target | `deliver_...` in `app/delivery.cc`, a card in `web/src/pages/integrations.tsx` |
| support another model output | a plugin (`picocam/sdk/`), no firmware change needed |
| add an API call | `app/api.cc`, or `register_routes` of the module it belongs to |

One rule matters more than the rest: **nothing on the event loop may block** for more than about a millisecond. Building and testing:
[Building from source](BUILDING.md).
