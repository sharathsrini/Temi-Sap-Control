<p align="center"><a href="https://sharathsrini.github.io/temi/"><img src="docs/robot.gif" width="100%" alt="With the old app the robot delivers order 1 to the library again and again. With the new one it delivers all three orders, once each"></a></p>

**[Send the robot](https://sharathsrini.github.io/temi/)**: file an order in the business system and watch it reach a robot in the office. Then cut the network, block the corridor, close the app half way, or go back to the old app and see why it never got past order one. No robot or SAP system needed.

<p><a href="https://github.com/sharathsrini/Temi-Sap-Control/actions/workflows/run.yml"><img src="https://github.com/sharathsrini/Temi-Sap-Control/actions/workflows/run.yml/badge.svg" alt="Tests and Android build"></a></p>

This repo is the Android app that runs on a [temi](https://www.robotemi.com/) robot. It reads orders from SAP HANA, works out which saved place each one means, drives there, and says out loud what it is doing.

## Where it breaks

Everything in this section comes from [`examples/limits.mjs`](examples/limits.mjs), a simulation. A test fails if the two disagree. It has not been measured on a real robot.

<!-- limits:begin -->
Each cell is 20 runs of 500 orders, seeds 1 to 20: the middle run, then the lowest and highest in brackets. About one order a minute, 2% to unknown places, 5% of drives blocked once, and about 1% during which the app closes for up to a minute. Both versions ask SAP every 10 seconds. The old app really asked only when someone pressed its button.

| | Network fails | Never delivered | Driven twice or more | Marked done but never driven | Typical wait, seconds |
|---|--:|--:|--:|--:|--:|
| Before | 1% | 499 (499–500) | 1 (0–1) | 0 | none |
| Before | 5% | 499 (499–500) | 1 (0–1) | 0 | none |
| Before | 20% | 499 (499–500) | 1 (0–1) | 0 | none |
| Before, and a person closes each order in SAP | 1% | 0 | 486 (479–494) | 0 (0–1) | 99 (60–279) |
| Before, and a person closes each order in SAP | 5% | 0 | 485 (478–489) | 0 (0–2) | 130 (56–392) |
| Before, and a person closes each order in SAP | 20% | 0 | 470 (460–475) | 0 (0–2) | 174 (101–603) |
| After | 1% | 0 | 4 (0–7) | 0 | 18 (17–18) |
| After | 5% | 0 | 4 (1–7) | 0 | 18 (17–19) |
| After | 20% | 0 | 3 (0–6) | 0 | 20 (19–21) |
| After, but a restart wipes its memory | 1% | 69 (0–250) | 237 (0–381) | 0 | 26 (17–3298) |
| After, but a restart wipes its memory | 5% | 144 (0–286) | 213 (90–330) | 0 | 24 (18–7180) |
| After, but a restart wipes its memory | 20% | 151 (0–297) | 238 (0–377) | 0 | 32 (19–7269) |

*Why it failed before:* the app always took the first order marked `PENDING`, and nothing ever changed that mark. So it drove the first order again and again, and never got to the second. With a person closing orders by hand nothing is lost, but the app asks again before the person gets there, and drives the same order twice.

**What I did not expect.** The network hardly matters. Losing one question in five changes the typical wait from 18 to 20 seconds and loses nothing, because the app just asks again. What hurt was memory: who knows that this order is done?

**What is still wrong.** After 500 orders, SAP still lists 500 of them as `PENDING`. The robot knows which are done and SAP does not. Fixing that needs a call that changes an order's status, and this app only knows how to read the list. Without a system to check against, that call is not guessed here. The app already produces the message, as `Report(id, DONE)`, and writes it to its log.

A few orders can still be driven twice: 4 (1–7) of 500. If the robot arrives while the app is closed, nobody hears it, and the app goes again to be sure. The other choice, not going, would sometimes lose an order. The last three rows show why the memory has to survive a restart: without it, the robot starts the whole list again.
<!-- limits:end -->

## How it works

```mermaid
sequenceDiagram
    participant S as SAP HANA<br/>OData v4 CommandSet
    participant A as Android app<br/>on temi
    participant E as errands<br/>plain Kotlin
    participant R as temi robot
    A->>S: GET CommandSet
    S-->>A: orders (ID, Action, Target, Status)
    A->>E: fetched(orders, places)
    E->>E: skip what is done, refuse unknown places,<br/>write down the one it takes
    E-->>A: Say "Going to Room B", Go Room B
    A->>R: speak, goTo
    R-->>A: complete, or abort
    A->>E: robot(place, status)
    E-->>A: Report(id, DONE), or try again
```

Every decision is in [`errands/`](errands/src/main/kotlin/errands/Runner.kt), about 100 lines of Kotlin that know nothing of Android, SAP or the robot:

- An order that has ended is never started again, however often SAP sends it.
- An order for an unknown place is refused, and the next one gets its turn.
- A blocked robot tries three times, then gives up and says so.
- The order under way is written to storage before the robot moves, so a restart goes on with it.

| Folder | What it holds |
|---|---|
| [`errands/`](errands) | The decisions, and their tests |
| [`situations/`](situations) | Short stories, such as “the app restarts half way”, each with the answer it must get. 11 are written by hand and 300 are random |
| [`app/`](app/src/main/java/com/example/temisap) | The Android app: buttons, speech, storage and the SAP client |
| [`playground/`](playground) | The page. Its JavaScript must answer all 311 stories exactly as the Kotlin does |

## Run it

```bash
git clone https://github.com/sharathsrini/Temi-Sap-Control.git
cd Temi-Sap-Control
python3 -m http.server -d playground            # the page, at http://localhost:8000
node --test tests/*.test.mjs                    # its tests, needs Node 22
./gradlew :errands:test                         # the Kotlin tests
```

For a robot, create `local.properties` next to `settings.gradle`. It is not in git.

```properties
sap.url=https://your-system.example.com/odata/v4/robot/
sap.user=...
sap.password=...
```

Map SAP's names to the robot's saved places in [`Places.kt`](app/src/main/java/com/example/temisap/Places.kt), then:

```bash
./gradlew installDebug                          # with the temi connected over adb
```

**Fetch from SAP** runs the real flow. **Test with mock data** sends the robot to the first place in `Places.kt`, so you can show it without a SAP system. GitHub Actions builds the APK on every push, without any settings of yours in it.

Built with Kotlin, temi SDK 1.137.1, Retrofit and OkHttp; minimum Android SDK 23, target 33. temi and SAP are trademarks of their owners. This project is not affiliated with either.

---

<sub>By <a href="https://github.com/sharathsrini">Sharath Srinivasan</a> · more work at <a href="https://sharathsrini.github.io">sharathsrini.github.io</a></sub>
