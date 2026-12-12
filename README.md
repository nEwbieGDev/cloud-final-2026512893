# Cloud Computing Final Project - Scenario S03

- Name: Weerasinghe Arachchige Nirosh Charuka (위라싱하 아라치치게 니로쉬 차루카)
- Student ID: 2026512893
- Scenario: S03 - University Server Room
- Customer: the university IT centre. They want an early warning when the small server room gets too hot or when there is a risk of condensation.

- Demo video: https://youtu.be/oXrXO5Mv4U0

## What I built

I took the SenseCloud pipeline from the labs and changed it for my scenario. My Wokwi ESP32-S3 with a DHT22 sends temperature and humidity to IoT Hub every 20 seconds as device `s03-2026512893`. A Function calculates the dew point and a status for every reading and saves it in Cosmos DB. A web dashboard shows the readings live through SignalR, and I get an email when the temperature goes above 27 °C or when the device stops sending for 5 minutes. For the extension I chose C3 (history API and chart).

## Architecture

```mermaid
flowchart LR
    W["Wokwi ESP32-S3 + DHT22<br/>s03-2026512893"] -->|"MQTT, every 20 s"| H["IoT Hub<br/>overobot-iot-newbie"]
    H -->|"to-archive"| B[("Blob Storage<br/>raw-telemetry")]
    H -->|"to-events / to-functions"| EV["built-in events endpoint"]
    EV --> P["processTelemetry"]
    P --> C[("Cosmos DB<br/>iotdb / telemetry")]
    C -->|"change feed"| BR["broadcastReading"]
    BR --> S["SignalR<br/>hub: sensors"]
    S -->|"newReading"| D["Dashboard"]
    D -->|"/api/readings"| GR["getReadings"] --> C
    D -->|"/api/history"| GH["getHistory"] --> C
    D -->|"/api/negotiate"| N["negotiate"] --> S
    H -->|"RouteToEventGrid"| EG["Event Grid<br/>temperature > 27"]
    EG --> LA["Logic App<br/>s03-serverroom-alert"] --> M1["alert email"]
    H -.->|"no messages for 5 min"| AM["Azure Monitor<br/>s03-silent-device"] --> M2["silent device email"]
```

How the data moves:

1. The device keeps one MQTT connection open and only reconnects if it drops (or when the SAS token is about to expire). The topic has `$.ct=application%2Fjson&$.ce=utf-8` so IoT Hub knows the body is JSON. Without this the Event Grid filter can't read the temperature.
2. IoT Hub routing saves every raw message to Blob Storage and also sends it to the built-in endpoint, where processTelemetry picks it up.
3. processTelemetry adds `dewPoint` and `status` and writes the document to Cosmos DB.
4. broadcastReading is triggered by the Cosmos DB change feed and pushes each new document to SignalR, so the dashboard only shows data that was really saved.
5. The dashboard loads the last 20 readings from getReadings once, then listens to SignalR for new ones.
6. For alerts, IoT Hub also sends telemetry events to Event Grid, and a filter only lets readings above 27 °C through to the Logic App. Azure Monitor separately checks the IoT Hub message count.

## Resources

Everything is in the resource group `overobot` in Korea Central, except the Log Analytics workspace that Azure created in `DefaultResourceGroup-SE`. Every resource has the tags `course = cloud-final` and `scenario = S03`. I reused the resources from the labs because the free tier only allows one IoT Hub and one free Cosmos DB account.

| Name | Type | Tier / plan | Region | Tags |
|---|---|---|---|---|
| overobot-iot-newbie | IoT Hub | F1 Free | Korea Central | course=cloud-final, scenario=S03 |
| newbiecloud00 | Storage account | Standard LRS | Korea Central | course=cloud-final, scenario=S03 |
| newbie-cosmos-db | Cosmos DB (NoSQL) | Free tier, telemetry 400 RU/s + leases 400 RU/s | Korea Central | course=cloud-final, scenario=S03 |
| newbiefunc | Function App (Node.js 22) | Consumption | Korea Central | course=cloud-final, scenario=S03 |
| ASP-overobot-ba27 | App Service plan | Consumption | Korea Central | course=cloud-final, scenario=S03 |
| newbiefunc | Application Insights | Pay-as-you-go | Korea Central | course=cloud-final, scenario=S03 |
| DefaultWorkspace-daec62a8-... | Log Analytics workspace | Pay-as-you-go | Korea Central | course=cloud-final, scenario=S03 |
| senscloudnewbie-signalr | SignalR Service | Free_F1 | Korea Central | course=cloud-final, scenario=S03 |
| s03-serverroom-alert | Logic App | Consumption | Korea Central | course=cloud-final, scenario=S03 |
| iothub-events | Event Grid system topic | Pay per operation | Korea Central | course=cloud-final, scenario=S03 |
| s03-silent-device | Metric alert rule | Standard | Global | course=cloud-final, scenario=S03 |
| s03-silent-ag | Action group | - | Global | course=cloud-final, scenario=S03 |
| Application Insights Smart Detection | Action group (made automatically) | - | Global | course=cloud-final, scenario=S03 |

I also set a monthly budget `s03-budget` of ₩5,000 on the subscription, which emails me at 50% and 80% of actual cost and at 100% of forecast. So far the whole project costs about ₩400 a month.

## Dew point and status

From my scenario card, with T = temperature (°C) and RH = humidity (%):

```
g = ln(RH / 100) + (17.62 * T) / (243.12 + T)
dewPoint = (243.12 * g) / (17.62 - g)
```

In processTelemetry this is `Math.log` for ln, and I round to 2 decimals with `Math.round(x * 100) / 100`. The status is chosen from the rounded value:

- below 5 -> `LOW` (blue on the dashboard)
- 5 up to 15 (not including 15) -> `NORMAL` (green)
- 15 or more -> `CONDENSATION RISK` (red)

If humidity is 0 or missing the reading is skipped, because ln(0) is minus infinity.

Test vectors:

| T (°C) | RH (%) | Card says | I got | Status |
|---|---|---|---|---|
| 22 | 45 | 9.52 | 9.52 | NORMAL |
| 26 | 80 | 22.28 | 22.28 | CONDENSATION RISK |

Neither of these sends an email because both are 27 °C or below. I also tested 34.7 °C / 40 %, which gave 19.12 (CONDENSATION RISK) and did send an email.

## API and dashboard

getReadings returns the latest 20 readings of my device:

```sql
SELECT TOP 20 c.deviceId, c.scenario, c.temperature, c.humidity, c.dewPoint, c.status, c.receivedAt
FROM c WHERE c.deviceId = 's03-2026512893' ORDER BY c._ts DESC
```

CORS on the Function App is `*` like in class. The API still needs a function key, so CORS only decides which websites the browser lets read the response.

The dashboard (`dashboard/dashboard.html`) shows temperature, humidity, dew point with a coloured status badge, and a chart. The widget from my card is "Time since last reading": it counts up every second with `setInterval` and turns red after 60 seconds. Normally it resets around 20 s because that's my send interval.

The function address and key are in `dashboard/config.js`, which is in `.gitignore`. Only `config.example.js` is in the repo. To run it, copy that file to `config.js`, fill in your values, and open `dashboard.html` with Live Server.

## Alerts

Email alert: an Event Grid subscription `s03-temp-alert` on the IoT Hub, only Device Telemetry events, with the advanced filter `NumberGreaterThan: data.body.temperature, 27`. It calls the HTTP trigger of the Logic App `s03-serverroom-alert`, which sends the email through Outlook.com. The subject follows the card:

```
[S03] ServerRoom ALERT: @{triggerBody()?[0]?['data']?['body']?['temperature']} C, @{triggerBody()?[0]?['data']?['body']?['humidity']} %
```

for example `[S03] ServerRoom ALERT: 27.4 C, 40 %`. The workflow JSON is in `logicapp/workflow.json`.

Silent device alert: an Azure Monitor alert rule `s03-silent-device` on the IoT Hub metric "Telemetry messages sent", Total less than 1 over the last 5 minutes, checked every minute. The action group `s03-silent-ag` emails me.

## Extension: C3 History API and chart

I added a new HTTP function `getHistory`. You call it as `/api/history?from=...&to=...` with ISO times in UTC, and its Cosmos DB input binding runs:

```sql
SELECT TOP 500 c.deviceId, c.temperature, c.humidity, c.dewPoint, c.status, c.receivedAt
FROM c
WHERE c.deviceId = 's03-2026512893' AND c.receivedAt >= {from} AND c.receivedAt <= {to}
ORDER BY c.receivedAt ASC
```

`{from}` and `{to}` come from the query string and are passed to Cosmos DB as parameters, not glued into the SQL text. `receivedAt` is saved as an ISO string in UTC, so comparing the strings also compares the times. I put `TOP 500` so a very big range can't use too much of the free throughput.

On the dashboard there is a "History: dew point" box with From and To pickers and a Show button. The pickers are in my local time (KST), so the page converts them to UTC with `toISOString()` before calling the API, and then draws the dew point as a line chart.

Why I chose C3: it uses things I already had working (Cosmos DB, HTTP Functions, Chart.js), it doesn't need any new paid resource, and it shows a real Cosmos DB query with parameters. It also makes sense for a server room, because the IT staff can look back and see how the dew point changed, for example overnight, instead of only the current value.

## Problems I had

1. I tagged the resource group first and thought that was enough, but the resources didn't get the tags. Resource group tags are not inherited, so I had to tag every resource itself.
2. Test vector 2 first gave 22.38 instead of 22.28. My code was fine, the Wokwi slider was just at 26.1 °C instead of 26.0. After setting it exactly with the arrow keys it matched.
3. At one point Wokwi stopped sending for about 20 minutes. The browser pauses the simulation when the tab is in the background, so now I keep Wokwi in its own window.
4. The dashboard wasn't really live. broadcastReading had never run (0 invocations), and the page only changed because Live Server reloaded it. The Cosmos DB trigger needs a `leases` container, but `telemetry` was on autoscale up to 1000 RU/s, which is the whole free tier, so the container could never be created. I changed `telemetry` to manual 400 RU/s (Azure made me do it in two saves, first switch to manual at 1000 and then lower it) and created `leases` with partition key `/id` and 400 RU/s. That's 800 in total, still free. After restarting the Function App it worked and the dashboard updated by itself.
5. The silent device alert fired but no email came. Azure now asks you to verify the email of an action group, and the alert fired one minute before I verified mine. It only emails when the state changes, so I ran Wokwi until the alert resolved and then stopped it again, and then the email came.
6. Connecting Outlook.com in the Logic App didn't work at first because Safari blocked the sign-in popup. I allowed popups for portal.azure.com. I didn't use the Gmail connector because Google doesn't allow personal Gmail in a workflow that starts from an HTTP request.

## Folders

- `firmware/` - Wokwi sketch (device key removed), diagram.json, and the Wokwi link
- `functions/` - processTelemetry, broadcastReading, getReadings, negotiate, getHistory
- `dashboard/` - dashboard.html and config.example.js
- `logicapp/` - workflow.json from the Logic App code view
- `docs/evidence/` - screenshots 01 to 10

No keys or connection strings are in this repo. The device key, the function key and the connection strings only exist in Azure and in my local `config.js`.
