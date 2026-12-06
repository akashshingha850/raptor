# Bring-up

How to take the Raptor from a bench to a first flight. The steps come from `bisg_isaac/docs/hardware.md` and `docs/roadmap.md` (Phase 5). The exit test for the phase is a tethered or indoor hover and a 3 m square on VIO with props on, flown by the same `mission_square` that flies in the sim.

## Safety

- **Props off** until every bench step passes.
- An **RC kill switch** is mandatory. Prove it before any flight.
- Do **not** rely on Hold, RTL or Land as the failsafe while GPS-denied. EKF2 has no global position, so Hold and RTL will not engage, and `AUTO.LAND` flies toward lat/lon 0,0 (seen in the sim, 2026-09-25). The offboard-loss action (`COM_OF_LOSS_T`, `COM_OBL_RC_ACT`) is still open. Candidates are Descend, or Land once a global origin and a north-aligned yaw exist. Prove it in SITL first, then on the bench.
- Set `COM_RCL_EXCEPT` to 4 (offboard) only after the RC kill switch is proven.
- No `CBRK_*` circuit breaker is disabled in flight.
- Never load the sim's rate-loop gains onto the Pixracer ([twin.md](twin.md), gap 1).

## Before the bench

- [ ] Record the Orin NX RAM size, the L4T release and `nvcc --version` in [hardware.md](hardware.md)
- [ ] Record motors, props, ESCs and battery in [hardware.md](hardware.md)
- [ ] Weigh the drone and measure the CoM, then update the twin (see "Keeping the twin in sync" in hardware.md)
- [ ] Flash the Pixracer with PX4 v1.17.0 (same tag as the sim). Load `raptor.params`, **minus the sim-only rate block**. Set `MAV_SYS_ID` = 1
- [ ] Add the udev rule for `/dev/px4`
- [ ] Build the Jetson images: `docker/zed/build.sh jetson` (from `zed-ros2-wrapper` v5.6.0). Pull the arm64 `bisg/ros` image
- [ ] Set up `chrony` to the ground station, `nvpmodel` to MAXN or 25 W, and run `jetson_clocks`

## Bench checklist (props off)

1. Pixracer flashed with the pinned tag, params loaded, `MAV_SYS_ID` matches.
2. `mavros/state.connected == true` within 5 s of the container starting.
3. The ZED wrapper publishes `odom` at the expected rate and the TF chain is complete. Run `tests/zed_sdk_check.py --drone 1 --no-gt`.
4. `zed-bridge` sends `mavros/odometry/out`. In the QGC MAVLink console, `ekf2 status` shows external vision fused with small innovations, and local position is valid with no GPS.
5. Check the rangefinder and flow: `distance_sensor` and `sensor_optical_flow` publish, and `cs_rng_hgt` and `cs_opt_flow` are set in `estimator_status_flags`.
6. Move the drone by hand. `mavros/local_position/pose` should follow the ZED odom to within 5 cm over 1 m.
7. OFFBOARD is accepted on the bench (`mission_square --dry-run`: mode switches, no arm).
8. RC kill switch and the offboard-loss failsafe are verified in SITL first, then on the bench.
9. Run MRGCS's **Sensors** tab "analyse flight" (props on, on a tether, about 3 minutes, needs about 2 m clear ahead and to the left). It reports which source EKF2 should trust for heading, height and horizontal velocity on this drone, the ZED's latency, and the `param set` lines to apply. Use it to settle the heading source and `EKF2_EV_CTRL` below. "Record by hand" works with the motors off.
10. Record the real unit's ZED `K` in [hardware.md](hardware.md). Check the trajectory against a tape measure. Check MAVROS idle CPU and command round-trip time with the wrapper running.

## First flight

Fly on a tether, indoors, over a textured floor.

1. Check the zed-bridge odometry **before** arming. The Pixracer will arm without VIO ([twin.md](twin.md), gap 11).
2. Hover, then fly the 3 m square with `mission_square`.
3. Review the flight log: EKF2 innovations and the EV delay (`EKF2_EV_DELAY` is 0 while samples are stamped at capture time).
4. Overlay the real trajectory on the sim trajectory for the same mission. Feed the differences back into the twin.

## Open items

Kept short on purpose. The live list is `bisg_isaac/docs/todo.md`.

- [ ] Real rate-loop tune for the 5" whoop
- [ ] Real thrust curve, mass, CoM and inertia
- [ ] Heading source on the real drone: magnetometer or ZED, checked indoors (MRGCS Sensors tab, step 9)
- [ ] `EKF2_EV_CTRL` on the Pixracer: 13 (position, velocity and yaw) is the value noted for the real camera in the sim params, but the sim default is 4. Decide after the bench
- [ ] Offboard-loss failsafe in GPS-denied flight
- [ ] Baro noise near the floor, and `EKF2_BARO_NOISE`
- [ ] IMU-fused tracking (`GEN_3`) on for the hardware bench
- [ ] Orin NX memory budget: mapping adds about 4 GB, object detection about 4 GB, body tracking about 7 GB
- [ ] Hardware swarm (Phase 7): drone count is undecided
