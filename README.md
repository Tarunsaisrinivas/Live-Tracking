# Fleetline

Fleetline is an Android and iOS logistics demo. An admin dispatches orders, drivers manage deliveries, and customers track their own active orders. Each installation has its own local data. Use fictional records only. The role selector and account switcher are demonstration features.

## Run locally

Use Node 22.13 or newer and npm. The project uses Expo SDK 58, React Native 0.88, React 19, strict TypeScript, Expo Router, Zustand, Zod, React Hook Form, Expo File System, Secure Store, Location, Network and Sharing. Maps use React Native Maps. Reanimated, Gesture Handler, Safe Area Context, Material Community Icons and StyleSheet provide the mobile UI.

```sh
npm ci
npx expo start
```

Open the QR code in a compatible SDK 58 Expo Go installation. Press **a** for a running Android emulator or **i** for the iOS Simulator on macOS. Expo Go includes the native modules used here. This project targets Android and iOS. For new native dependencies, use `npx expo install <package>` and rebuild the development client.

## Demo sign-in

| Role | Login | Password |
| --- | --- | --- |
| Admin | admin@example.com | Demo1234 |
| Customer | CUS-001 or customer1@example.com | Demo1234 |
| Lorry driver | DRV-001 or 0000002000 | Demo1234 |

Each login screen can fill a demo account. The admin password is in admins.json. Drivers and customers use the shared demo password in settings.json. Sign-in saves only a role and ID in Secure Store. The app revalidates the account on launch. Sign out clears the session.

## Android and iOS maps

Expo Go supplies its own map configuration. Android builds use Google Maps. Enable Maps SDK for Android in Google Cloud and restrict a key to the Android package `com.fleetline.logistics` and the SHA-1 of the signing certificate for that build. Supply `GOOGLE_MAPS_API_KEY` through a local .env file or the EAS build environment. app.config.js passes it to the react-native-maps plugin. Keep the key out of source control and rebuild after changing it. The native app includes the restricted key.

iOS uses Apple Maps with bundle identifier `com.fleetline.logistics`. No Google key is required. Use a Google Play-enabled Android emulator or an Android device with Play services. Network access may be required for map tiles and address lookup.

For a custom development build, install the development client and configure EAS. Use a unique package and bundle identifier for your organization before distribution.

```sh
npx expo install expo-dev-client
npx eas-cli@latest build:configure
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios
npx expo start --dev-client
```

An iOS device build needs Apple signing and device registration. For an iOS Simulator build, set `ios.simulator` to true in the development profile. Use Android Studio's emulator or Xcode's simulator to supply test positions.

## Tracking

- **Device GPS** requires a driver to start sharing from Live Location during a trip. The app explains the request before asking for foreground permission. Allow precise location for best results. If denied, enable permission under the app's system settings. Enable device location services first.
- High accuracy uses a 3000 ms target where supported. The operating system controls actual delivery. The app accepts fixes roughly three seconds apart. Reverse geocoding uses a cached address for up to 90 seconds, with an earlier refresh after movement over 200 m and at least 15 seconds.
- **Demo simulation** reads fictional Hyderabad waypoints from settings.json. It loops through them every three seconds and labels the positions as demo data. It continues across demo role changes in the foreground. It never requests GPS access.
- A single foreground tracking session is supported. Device GPS stops on role change. Both modes stop on sign-out, backgrounding, explicit stop or completion of the tracked assignment. Restart sharing after returning to the foreground. Use controls while parked.
- The map shows the latest vehicle position and the pickup and destination pins. The distance is straight-line distance. Estimated arrival uses that distance and current speed, so it can differ substantially from road travel time. The view flags updates older than 15 seconds. Offline GPS may still work with limited address or tile availability.

## Test the delivery workflow

1. Sign in as admin. Open Customers, tap Add, and enter a fictional customer with a unique email, 10-digit mobile, six-digit PIN, address and coordinates. Save.
2. Under More → Vehicles add a vehicle with a unique registration and a capacity of 1000 kg. Under Drivers add a driver and select the vehicle. Record the IDs displayed in the lists.
3. Under More → Products add two active products. Weight and package count are per unit. In Orders → New choose the customer and enter quantities for both products. Enter the pickup address and coordinates, check the filled destination and enter a future date in YYYY-MM-DD format.
4. Open Assign deliveries. Select the order and driver, verify the combined weight and confirm. Try a smaller vehicle to check capacity validation. You can also select multiple orders across customers.
5. In More → Switch demo role choose the new driver. Open Deliveries, select the order, confirm pickup, start the trip and mark the order in transit. Start demo simulation on Live Location. Watch the area, marker and timestamp change over several updates.
6. From Profile switch to the customer. Check the active card, products, driver, vehicle and Track map. Verify orders belonging to other customers are absent. Switch to admin and check the fleet map.
7. Switch back to the driver. Open the order and progress through arriving and delivery confirmation. Verify the status in admin and customer views. Restart the app and confirm the saved session, order and history.
8. Repeat with a fresh trip using GPS. Test a denied permission, disabled services, offline mode and backgrounding. Check that the app stops sharing when the trip ends. GPS readings and map rendering require a native runtime.

Run the automated checks with `npm test`, `npx expo lint` and `npx tsc --noEmit`. The Node tests use real temporary JSON files, mocked native services and a controlled clock. They cover account switching, saved orders, capacity, transitions, location samples, restart, invalid JSON, empty lists and interrupted writes.

## Local storage and recovery

On first launch, each missing dataset is initialized from src/data/seeds into `Paths.document/logistics-data/`. The files are admins, customers, drivers, vehicles, products, orders, assignments, locations, location-history, delivery-history and settings, all with a .json extension. Subsequent reads use the writable files. Pull down on a list to reload them.

The store validates JSON with Zod, serializes transactions and uses a temporary file and backup for replacement. An interrupted multi-file transaction is replayed from pending.json. Invalid files surface a recovery screen with Retry and Reset. The retention setting limits the shared location history to the most recent 300 samples by default. Latest positions are stored separately. Order lines preserve the product description used at dispatch. Linked records are protected from deletion, including records referenced in historical orders.

Admin → More → Export JSON opens the native share sheet for a snapshot containing all datasets, including demo credentials and positions. Reset demo data replaces local records after confirmation. Export first if you want to retain a copy. A reset also stops tracking.

## Project structure and future integration

- src/app contains Expo Router layouts, protected role groups, tabs and route entry points.
- src/features contains the role screens and forms. src/components contains the shared theme, controls, navigation and maps.
- src/data contains Zod models, the dispatch rules, seed data, the JSON repository and Expo file adapter.
- src/stores/app.ts connects persistent operations to Zustand. src/services/tracking.ts owns the subscription, simulation and address cache.

A future connected implementation can move identity checks and dispatch transactions to a server, replace the storage boundary with an authenticated repository, and send GPS samples to a transport adapter. Subscribe to authorized order and assignment events through a WebSocket client and apply them to the existing Zustand state. Enforce role and order access on the server, handle reconnects with versioned snapshots, and deduplicate queued writes. The current local JSON files and demo authentication provide no synchronization or production access control.
