# Mission

## What RAPTOR is for

**R**eal-time **A**utonomous **P**atrol for **T**actical **O**peration & **R**econnaissance. The drone is meant to go into a space where there is no GPS, explore it without a pre-made map, detect what matters, move to it, and report, with perception and decisions running on board. The tagline of the first build was *Explore, Detect, Respond, Fully Autonomous*.

This repo documents the hardware that mission flies on. The mission code is in [ultrahack2026](https://github.com/akashshingha850/ultrahack2026); the simulator and shared software stack are in [bisg_isaac](https://github.com/akashshingha850/bisg_isaac).

## Generation 1: UltraHack 2026

Team 9 (Akash Bappy, Taufiq Ahmed, Abu Taher, Sujith Srinivasan) flew RAPTOR at Nokia Arena, Tampere. From a random start in a roughly 60 × 30 m GPS-denied indoor arena, the drone had to find a smoke plume (primary target) and a human and fire (secondary), fly to the source, inspect it, and return to launch.

Mission pipeline, from the ultrahack2026 README:

```
start recording + detection → wait for GUIDED
  → target already in view? → approach
  → else 360° spin failsafe → reactive LiDAR exploration until the primary is detected
  → visual-servo approach to 3 to 4 m
  → orbital scan if a secondary target is still missing
  → return to launch
```

| | Generation 1 (UltraHack 2026) | Generation 2 (this repo) |
|---|---|---|
| Flight controller | Pixracer Pro, ArduCopter | Pixracer, PX4 v1.17.0 |
| Companion | Jetson Orin Nano | Jetson Orin NX |
| Positioning | EKF on optical flow and rangefinder, no compass | EKF2 on ZED Mini visual odometry, optical flow, rangefinder, barometer, magnetometer |
| Obstacle sensing | Slamtec RPLidar C1, 360°, 12 m | ZED Mini stereo depth (no LiDAR recorded yet) |
| Camera | SIYI A8 Mini gimbal | ZED Mini, fixed |
| Detection | Custom YOLO (fire, smoke, human), TensorRT FP16 | Not ported yet |
| Airframe | Not recorded here | 5" ducted cinewhoop |
| Simulation | Gazebo-based tests | Isaac Sim digital twin |

## What generation 1 learned

From the ultrahack2026 results:

- **Worked:** ran end to end in simulation, near-full mission in live flight, YOLO found the targets including a real human, the drone chose the right heading and closed in.
- **Less successful:** return to launch drifted because it ran on optical-flow odometry. A human behind smoke was marked as the critical point. The LiDAR missed the arena's safety net and the drone hit it. The model did not recognise the artificial fire, since it was trained on real outdoor fire and smoke.
- **Listed as future work:** indoor return-to-home on visual-inertial odometry instead of optical flow, open-vocabulary detection, and a depth camera for thin obstacles that LiDAR misses.

Generation 2 adds the first and the last of those as hardware: the ZED Mini gives visual-inertial odometry and stereo depth. Open-vocabulary detection is not part of this repo yet.

## What runs on the current platform

Everything below flies on, or is built for, the generation-2 airframe and its twin. All of it talks to the drone through the same ROS 2 topics.

| Project | What it does | State |
|---|---|---|
| [bisg_isaac](https://github.com/akashshingha850/bisg_isaac) | The digital twin: Isaac Sim 6.0, Pegasus, PX4 SITL, MAVROS, the ZED stack, a `./bisg` CLI | Single-drone twin flies end to end, GPS-denied, in the Isaac Warehouse |
| [MRGCS](https://github.com/akashshingha850/MRGCS) | Ground station in the browser or as an Electron app. Dashboard with live ZED video, navigation telemetry, a live 3D map from ZED visual-inertial SLAM, ARM/takeoff/land, an autonomous waypoint mission planner, and barcode detection that builds a geolocated inventory from a warehouse scan | Runs on the drone's companion computer and against the sim. Works with ArduCopter or PX4 |
| [Kinetix](https://github.com/akashshingha850/kinetix) | Next-best-view photogrammetry: the drone plans its own camera views to reconstruct objects and whole rooms in fewer flights | Phase K1. A planned 2-minute tour of the Warehouse reconstructs with every keyframe registered and 8 cm camera error, in the twin. Real-drone flights are phase K6 |
| [Rusko](https://github.com/akashshingha850/rusko) | Photorealistic 3D world of Rusko, Oulu, built from about 700 DJI drone photos per season (summer and winter), as a simulation environment | Pipelines written. Check its roadmap for what has been run |
| [ultrahack2026](https://github.com/akashshingha850/ultrahack2026) | Generation 1: the autonomous search-and-detect mission | Flew at UltraHack 2026, ArduPilot stack |

MRGCS also has a **Sensors** tab that measures, on a given drone in a given room, which source EKF2 should fuse for heading, height and horizontal velocity, and how large the ZED's latency is. Its "analyse flight" gives the PX4 parameters to set. That is the tool for the heading-source and `EKF2_EV_CTRL` questions in [bring-up.md](bring-up.md).

### Fleet

The twin boots 2 and 4 drones at once, and each arms, takes off and lands on its own (Iris models without cameras). The Raptor model and the ZED stack run as a single drone for now. A real swarm is a later phase, and the drone count is undecided.

## Not done yet

As far as the repos show, these are open:

- The mission code in ultrahack2026 talks to ArduPilot in GUIDED mode. The current stack uses PX4 with MAVROS and an offboard controller (`bisg_vehicle`). The mission has to be ported before it flies on this airframe or in the twin.
- The detection model and its on-board TensorRT pipeline are not on the Orin NX stack.
- Obstacle sensing: the ZED depth has not been shown to catch thin obstacles such as nets. Whether to add a LiDAR to this airframe is undecided.
- Real-drone flight with the full stack. See [bring-up.md](bring-up.md).
