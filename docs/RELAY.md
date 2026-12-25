# Watching with many people: relay, WebRTC and QUIC

The camera shows live video in your browser by itself. **Most people do not need this page.** Use a relay if

- more than about five people watch at the same time,
- you want WebRTC or QUIC, for example in your own web page, or
- cameras and viewers are in different networks.

```mermaid
flowchart LR
    cam["PicoCam"] -->|"RTSP, one connection,<br/>only while somebody watches"| relay["MediaMTX<br/>on a PC, NAS or Raspberry Pi"]
    relay -->|"QUIC (MoQ), port 8892"| b1["Browser"]
    relay -->|"WebRTC, port 8889"| b2["Browser"]
    relay -->|"HLS, port 8888"| tv["TV, old phone"]
    relay -->|"RTSP, port 8554"| nvr["Recorder, VLC"]
```

## Why not QUIC on the camera itself?

QUIC encrypts and tracks every packet in software. These boards have one small processor core and 64 to 256 MB of memory, shared with the
encoders and the AI, so each viewer would take power away from detection. A relay takes **one** plain stream from the camera, however many
people watch, and speaks every modern protocol. The board stays free for what only it can do.

[MediaMTX](https://mediamtx.org) is free (MIT licence), a single file, and supports Media over QUIC (MoQ), which its authors
[describe as](https://mediamtx.org/docs/read/moq) slightly faster than WebRTC. The standard behind it is still a draft; if a browser refuses it, use WebRTC.

## Set it up in five minutes

**1. Make an account for the relay.** On the camera: *System > Users*, add a user with the role **Viewer**, for example `relay`.

**2. Get the relay.** In the folder of this project:

| Windows (PowerShell) | Linux, macOS, Raspberry Pi |
|---|---|
| `powershell -ExecutionPolicy Bypass -File .\relay\get-mediamtx.ps1` | `bash relay/get-mediamtx.sh` |

The script downloads a fixed version from the project's releases and compares it with the published checksum.

**3. Tell it about your cameras.** At the end of `relay/bin/mediamtx.yml` replace `paths: {}` with:

```yaml
paths:
  gate:
    source: rtsp://relay:password@192.168.1.64/live/sub
  gate_full:
    source: rtsp://relay:password@192.168.1.64/live/main
```

**4. Start it.** Windows: `cd relay\bin`, then `.\mediamtx.exe`. Others: `cd relay/bin && ./mediamtx`. Allow it through the firewall for your
private network.

**5. Watch.** `<pc>` is the address of the computer that runs the relay.

| | Address | Delay | Good to know |
|---|---|---|---|
| WebRTC | `http://<pc>:8889/gate` | very low | works in every current browser |
| QUIC (MoQ) | `https://<pc>:8892/gate` | very low | the browser warns about the self-signed certificate; needs port 8892 for TCP **and** UDP |
| HLS | `http://<pc>:8888/gate` | a few seconds | TVs and older devices |
| RTSP | `rtsp://<pc>:8554/gate` | low | recorders, VLC |

Set the stream to **H.264** on the camera (*Video*). Many browsers cannot play H.265 over WebRTC.

## Together with the EdgeAI server

`server/start.ps1` starts the relay as well, and the server adds every camera that reports to it. It only needs the camera logins. Put them
in `server/edgeai.env`:

```ini
EDGEAI_CAMERAS=192.168.1.64=relay:password,192.168.1.65=relay:other
EDGEAI_API_KEY=a-long-random-text
```

To accept events only from your own cameras, add `EDGEAI_CAMERA_KEYS=1`, create a key with the role *camera* in the dashboard (*Settings*) and enter
it on each camera under *Integrations > EdgeAI server*. Do this in the reverse order on a running system: keys first, then the switch.

A login is tied to one address on purpose, so that the server does not hand it to any device that merely claims to be a camera. Passwords in this list must
not contain a comma.

## Safety

- With these settings **everybody in your network can watch** what the relay offers, without a password. To change that, set a user and password
  under `authInternalUsers`.
- `relay/bin/mediamtx.yml` and `server/edgeai.env` contain camera passwords. Git ignores them; do not share them. Always use a *Viewer* account.
- Do not open these ports to the internet. Use a VPN such as WireGuard or Tailscale to watch from outside.

## It does not work

| You see | Reason |
|---|---|
| "no stream is available" or 404 | The name in the address is not under `paths` |
| 401 in the relay's window | Wrong camera login. In `mediamtx.yml` write `@ : / ? #` in a password as `%40 %3A %2F %3F %23` |
| Picture on the same PC, not on others | Firewall: 8889/TCP and 8189/UDP for WebRTC, 8892 TCP and UDP for QUIC |
| Black picture | The stream is H.265: choose H.264 |

More: [MediaMTX documentation](https://mediamtx.org/docs/read/moq), [what its QUIC support covers](https://mediamtx.org/docs/publish/moq-clients).
