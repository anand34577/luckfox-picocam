# Rules and automation

A **rule** says when something is worth telling you. A **target** says where the message goes. An **external trigger** lets other
devices use the camera's pictures, recording and messages.

```mermaid
flowchart LR
    ai["What the AI sees"] --> rule["Rule<br/>what, where, when, only if"]
    mo["Motion"] --> ev
    ext["External trigger<br/>door contact, script, Home Assistant"] --> ev["Event<br/>picture and details"]
    rule --> ev
    ev --> rec["Recording"]
    ev --> msg["Telegram, email, webhook, MQTT, FTP"]
    ev --> io["Relay or lamp"]
```

**On this page:** [Your first rule](#your-first-rule) · [Rule types](#rule-types) · [Only when](#only-when) · [Recipes](#recipes) ·
[External triggers](#external-triggers) · [Too many or too few alerts](#too-many-or-too-few-alerts)

---

## Your first rule

"Tell me when a person enters the yard at night."

1. **AI & Analytics:** choose the template *People & vehicle detection* and press *Apply*.
2. **Rules & zones:** add a rule. Type: *Intrusion*. Object: *person*.
3. Tap the corners of the yard on the picture. On a phone this works with your finger.
4. Switch on **Only at certain hours** and press **Nights**.
5. Save. Then add a target under **Integrations**, for example Telegram, and send a test event.

## Rule types

| Type | Fires when | Typical use |
|---|---|---|
| Intrusion | an object enters the zone | yard, roof, machine area |
| Loitering | it stays in the zone for some seconds | somebody waiting at the door |
| Line crossing | it crosses a line, in one direction or both; also counts | visitors, vehicles in and out |
| Crowd | at least N objects are in the zone | queue at the till |
| Presence | an object is seen, with a pause between alerts | "is anybody there?" |
| Object record | once per object, when everything about it has been read | number plate or face log |
| **State change** | a whole-picture model reports a state for some seconds | gate open, lamp red, shelf empty |

*Motion detection* has a tab of its own and needs no AI.

## Only when

Each rule can be narrowed down. All of this is in the rule's window:

- **Conditions.** Up to eight, combined with *all are true* or *any is true*.

  | Comparison | Example |
  |---|---|
  | is one of / is none of | `plate_text` is none of your own plates. *Allow 1 misread character* forgives an 8 read as B |
  | contains / starts with | `plate_text` starts with `MH12` |
  | is known / is not known | `plate_text` is not known: the plate could not be read |
  | is more than / is less than | a number returned by your own server (raw stage) |

  Conditions can use **attributes** of the object (`plate_text`, `identity`, and the *result name* of each of your stages) and the
  **states** of whole-picture models. That makes "a person in the yard *while the gate is open*" a single rule.
- **Minimum certainty.** Ignore what the model is not sure about.
- **Only at certain hours.** A weekly grid. The camera's clock and time zone must be right (*Network & Time*).
- **Cooldown.** One message instead of thirty.

## Recipes

| I want | Do this |
|---|---|
| Open the gate for my own cars | Template *ANPR*. Rule *Object record*, condition `plate_text` *is one of* your plates. *Integrations > GPIO*: choose the pin and tick this rule |
| A message about unknown visitors only | Template *Face capture*, enrol your family under *Faces*. Condition `identity` *is one of* `unknown` |
| Know when the garage was left open | A classifier with the labels `open` and `closed` as whole-picture model `garage`. Rule *State change*, state `open`, must hold for 600 s |
| Count visitors per day | Template *People counting*, draw the line, reset the counter daily |
| Record only when something happens | *Storage & Recording > On events* |
| A picture when the doorbell rings | An external trigger, next section |

> A number plate can be printed on paper and held in front of a camera. Do not let a plate alone open something valuable.

## External triggers

Anything that can send an HTTP request can raise an event. The camera then behaves exactly as if a rule had fired: picture, recording,
messages, relay.

1. *Integrations > API & keys*: create a key with the role **Operator**.
2. Send:

   ```sh
   curl -X POST http://<camera>/api/trigger \
     -H "Authorization: Bearer pk_yourkey" \
     -d '{"name": "Doorbell", "label": "pressed", "attributes": {"door": "front"}}'
   ```

| Field | Meaning |
|---|---|
| `name` | Needed. What the event is called, up to 64 characters |
| `label` | A short detail, up to 64 characters |
| `attributes` | Up to 16 values: text, number, true or false |
| `picture` | `false` = no picture (default `true`) |
| `record` | `false` = do not start a recording (default `true`) |

The event has the type `custom`, so a target can be limited to external triggers. The same card in the web page has a **Try it now** button.

**Home Assistant** (`configuration.yaml`), then call `rest_command.camera_doorbell` from any automation:

```yaml
rest_command:
  camera_doorbell:
    url: "http://<camera>/api/trigger"
    method: post
    headers: { Authorization: "Bearer pk_yourkey" }
    content_type: "application/json"
    payload: '{"name": "Doorbell", "label": "pressed"}'
```

**ESP32 / Arduino:** an `HTTPClient` `POST` with the same header and text. **Another PicoCam:** a webhook sends its own event format, so
put Home Assistant, Node-RED or a small script in between.

Use the API key only on your own network, or use `https://`: over plain HTTP it can be read by others on the same network.

## Too many or too few alerts

| You see | Try |
|---|---|
| Alerts for trees and shadows | Use an AI rule instead of motion, or draw a smaller zone |
| Several alerts for one person | A longer cooldown |
| A distant person is missed | Raise the sub-stream resolution, or set a *detection area* |
| An object is found but the rule stays silent | The zone counts the **feet** (or wheels), not the head. Draw it on the ground |
| Nothing arrives, but the event is listed | *Integrations*: the badge on the target shows the last error |
| The rule is silent at certain hours | Its weekly grid, and the camera's clock |
