# Real drone and digital twin

The twin only counts as a twin if the code above the hardware does not change. This page lists what is shared, what differs, and where the sim is known to disagree with the real drone.

Facts here come from `bisg_isaac` (`docs/plan.md`, `docs/interface-contract.md`, `docker/sim/px4/raptor.params`, `docs/todo.md`), read 2026-12-06. That repo moves faster than this one, so check it when in doubt.

## What is shared

| Layer | Sim | Real | Shared? |
|---|---|---|---|
| Mission and fleet code (`bisg_vehicle`, Kinetix, MRGCS) | ROS 2 Jazzy container | ROS 2 Jazzy container | Same image |
| MAVLink bridge | MAVROS 2.15.1 | MAVROS 2.15.1 | Same image |
| Flight stack | PX4 v1.17.0 SITL | PX4 v1.17.0 on the Pixracer | Same tag |
| VIO | Real ZED SDK 5.4.1 running on the streamed ZED Mini twin | ZED SDK 5.4.1 on the camera | Same SDK and wrapper |
| VIO to EKF2 | `zed-bridge` odometry module | `zed-bridge` odometry module | Same code |
| PX4 parameters | `raptor.params` | the same file, with the exceptions below | One file |
| Interface | `/drone_1/...` topics, frames and units | `/drone_1/...` | The contract |
| Vehicle body | USD built from the Onshape CAD | the machine | Same CAD, placeholder mass |

## What differs

| | Sim | Real |
|---|---|---|
| Flight controller | PX4 SITL, fed by Pegasus | Pixracer, fed by its own sensors |
| IMU, baro, magnetometer | Pegasus models | Real parts |
| ZED Mini | Isaac twin streamed into the SDK | The camera. It has its own factory calibration |
| LW20 | Ray cast, 1 cm Gaussian noise | The sensor |
| PMW3901 | **Analytic**: true velocity divided by range, plus noise. No floor texture, lighting or blur | The sensor |
| Third-person camera (`chase/image`) | Sim only | None. That tile reads "no signal" |
| Ground truth | Exact pose, used by tests | None |
| Clock | Sim time | Wall time, `chrony` to the ground station |
| Transport | Docker host network on one machine | WiFi, with a zenoh bridge |

## Known sim-to-real gaps

Do not read the sim numbers as real-drone numbers. Each of these needs a bench or flight check on the Raptor.

1. **Rate-loop gains are sim-only.** The `MC_*RATE_*` block in `raptor.params` is tuned to a placeholder plant. **Never load those rows onto the Pixracer.** The real tune is still to do.
2. **Thrust curve and mass are placeholders.** The sim uses Pegasus' Iris thrust curve on an unweighed 0.8 kg body.
3. **Control allocation** (`CA_ROTOR*`) assumes the placeholder CoM. Re-copy it after weighing.
4. **Heading source.** In the sim, EKF2 takes yaw from the magnetometer (`EKF2_MAG_TYPE` 1, `EKF2_EV_CTRL` 4). The sim magnetometer is an ideal Earth field. Indoors on the real drone, motors and steel will disturb it. The fallback is `EKF2_EV_CTRL` 12 with `EKF2_MAG_TYPE` 5, with yaw from the ZED and the zed-bridge's Manhattan compass. Check the choice on the bench.
5. **ZED drift.** The sim ZED tracks without its IMU and loses heading in turns. The real camera fuses its IMU, but rotation still blurs features. The sim's drift results (a 359 m flight held within 1.76 m by EKF2) do not carry over until they are repeated on the real drone.
6. **Optical flow.** The twin does not model texture, lighting or blur. Mount the PMW3901 at least 8 cm above the floor when landed. The twin lost 0.44 m of position during touchdown because flow drops out below 8 cm.
7. **Height.** The twin's baro has no drift and no prop wash. The sim chose the baro as the height reference; the range-finder alternative failed over a table edge. Measure prop-wash height jumps near the floor on the real drone.
8. **Camera intrinsics.** The sim's `fx` is 529.8 px (HD720). Code must read `camera_info`, never hard-code `K`.
9. **Depth confidence.** In the sim the median is about 0.5 and the wrapper removes depth above 95. The real camera will differ.
10. **GPS-denied failsafes.** EV arrives as `LOCAL_FRD`, so EKF2 has no global position. Hold and RTL will not engage, and `AUTO.LAND` flies toward lat/lon 0,0. See [bring-up.md](bring-up.md).
11. **Arming without VIO.** EKF2 fuses a "valid fake position" at rest, so OFFBOARD arms even with the ZED down, and the estimate runs off at liftoff. Check the zed-bridge odometry before takeoff.

## Where each result lives

| Result | In `bisg_isaac` |
|---|---|
| VIO accuracy campaigns | `docs/vio-campaign.md`, `docs/data/` |
| Long-flight drift and the Manhattan compass | `docs/vio-drift.md` |
| Rangefinder and optical flow benchmark | `docs/range-flow.md` |
| ZED Mini stack and bench numbers | `docs/zed-stack.md`, `docs/zed-benchmark.md` |
| Live ROS graph and load | `docs/ros-graph.md` |
