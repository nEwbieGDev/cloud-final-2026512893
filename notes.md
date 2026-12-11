# Notes for README

## Test vector results
| Temperature | Humidity | dewPoint (mine) | Status (mine) | Card says |
|---|---|---|---|---|
| 22 | 45 | 9.52 | NORMAL | 9.52 NORMAL ✅ |
| 26 | 80 | 22.28 | CONDENSATION RISK | 22.28 CONDENSATION RISK ✅ |

## Problems I met and how I solved them
1. Tags on the resource group did not show on the resources. I learned that
   resource group tags are not inherited, so I tagged each resource separately.
2. Test vector 2 first gave 22.38 instead of 22.28. The Wokwi slider was at
   26.1 °C, not 26.0. After setting it exactly, the result matched the card.


   ## Routes
- to-archive -> archive-storage (Blob): raw message archive
- to-events -> events (built-in): keeps the built-in endpoint working
- to-functions -> events: from the lab; same endpoint, so no duplicates
  (IoT Hub delivers once per endpoint)


  - Blob folders use UTC time (Korea is UTC+9), so messages sent at 00:10 KST
  on Dec 9 are stored under 2026/12/08/15.


  3. Wokwi stopped sending for about 20 minutes while its tab was in the background
   (the browser pauses background tabs). Fix: keep Wokwi in its own visible window,
   and restart the simulation if needed.

   ## CORS
- Allowed origins: * (same as in class).
- Why it's OK: CORS only controls which websites a BROWSER lets read the API
  response. The API itself is still protected by the function key (authLevel: function).
- More secure option: list only my dashboard's address instead of *.


4. The live dashboard never updated. broadcastReading had 0 invocations ever.
   Cause: its Cosmos DB trigger needs a "leases" container, but the free tier
   limit of 1000 RU/s was already fully used, so it could not be created.

   5. The first silent-device alert sent no email. Azure now requires verifying the
   email address of an action group, and the alert fired one minute before I
   verified it. Alerts only email when the state changes, so I ran Wokwi until the
   alert resolved, then stopped it again. The "Activated" email then arrived.