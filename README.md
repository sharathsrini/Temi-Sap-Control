<p align="center"><img src="assets/banner.svg" width="100%" alt="Temi SAP Control: Sending a service robot on errands from SAP"></p>

<p align="center"><a href="https://github.com/sharathsrini/Temi-Sap-Control/actions/workflows/run.yml"><img src="https://github.com/sharathsrini/Temi-Sap-Control/actions/workflows/run.yml/badge.svg" alt="Android build"></a></p>

A small bridge between business software and a robot. Someone creates a command in SAP, such as "go to meeting room B". The app on the Temi robot reads it from SAP HANA, works out which saved map location that means, drives there, and says out loud what it is doing. It shows how an enterprise system can hand physical tasks to a robot without anyone touching the robot.

### How it works

```mermaid
sequenceDiagram
    participant S as SAP HANA<br/>OData v4 CommandSet
    participant A as Android app<br/>on Temi
    participant R as Temi robot
    A->>S: GET CommandSet
    S-->>A: commands (ID, Action, Target, Status)
    A->>A: pick first PENDING MOVE<br/>map SAP target to a saved location
    A->>R: speak "New command. Moving to ..."
    A->>R: goTo(location)
    R-->>A: START / GOING / COMPLETE / ABORT
    A->>R: speak "Task completed at ..."
```

| File | What it does |
|---|---|
| [`MainActivity.kt`](app/src/main/java/com/example/temisap/MainActivity.kt) | Buttons, location mapping, navigation, speech and status colours |
| [`SapHanaService.kt`](app/src/main/java/com/example/temisap/network/SapHanaService.kt) | Retrofit interface and the OData data classes |
| [`SapHanaApiClient.kt`](app/src/main/java/com/example/temisap/network/SapHanaApiClient.kt) | OkHttp client with the SAP connection settings |

The screen has two buttons: **Fetch from SAP** runs the real flow, and **Demo mode** sends the robot to a fixed location so you can show it without a SAP system.

### Run it

```bash
git clone https://github.com/sharathsrini/Temi-Sap-Control.git
cd Temi-Sap-Control
# set your SAP endpoint and credentials in SapHanaApiClient.kt
# and map your SAP targets to the robot's saved locations in MainActivity.kt
./gradlew installDebug        # with the Temi connected over adb
```

GitHub Actions builds the debug APK on every push with JDK 17 and Gradle 8.7. Each run's page has the APK to download, ready for `adb install` on the robot.

Built with Kotlin, Temi SDK 1.137.1, Retrofit and OkHttp; minimum Android SDK 23, target 33.

---

<sub>By <a href="https://github.com/sharathsrini">Sharath Srinivasan</a> · more work at <a href="https://sharathsrini.github.io">sharathsrini.github.io</a></sub>
