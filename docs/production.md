# From the ridge to the fall

## Timing and data

The player and exporter share a 60 Hz scene clock. The camera, contact events and shader uniforms are evaluated at the requested time. The interactive player adds a damped head offset. The exporter evaluates several instants within the shutter interval. Compare frames at the same time and quality setting. For repeatable vapor, also use the same subpixel sampling offset.

- [world.js](../js/world.js) loads meshes, camera samples and textures. The two file size tables describe the main asset set and the reduced images in `assets/p/`. Keep the tables in sync when replacing textures.
- The near snow grid stores high and low coordinate bytes in two RGB pixels. Preserve the PNG channels exactly. The surrounding mountain imagery is projected onto geometry, including a depth mesh for the distant panorama.
- [ridge.js](../js/ridge.js) joins the end of one grid to the start of the other in X order. At full detail 384 and 528 vertices require 910 triangles. The wider material blend hides the change in surface shading.
- [page.js](../js/page.js) controls framing, head movement, quality and recovery. The quality budget limits pixels and the number of samples in the vapor pass. The player keeps previous quality and interrupted-session settings in browser storage.
- [video.js](../js/video.js) computes its own shutter samples and camera jitter, then passes encoded chunks to the local muxer. See [the export guide](../VIDEO.md).

## Snow and the axe

The axe follows a precalculated rigid-body trajectory after release. Each texel records two surface heights with their activation times. The shader samples neighboring heights for shading. The fracture pass evaluates the trail in the original coordinates before applying each slab transform. Reversing those operations makes the groove slide across the fragments.

The hand trails use a second map. The red and green channels store cut depth and time. Blue and alpha store ridge height and time. The shader reveals the marks as each fingertip passes. This lets the exporter sample adjacent instants without rerunning the whole fall.

## Reading the fall

- 01:32–01:34. The main shelf tilts first. Secondary fragments slide across the bed as their support gives way.
- 01:34.46. The left glove loads against a stiffer patch, stretches the arm and breaks a small clump loose.
- 01:36.55. The foreground stays visible through the first wash of snow. The hands pull into a protective guard.
- 01:39.22. A piece of wind crust clips the left glove. A timed impulse drives the wrist and elbow. The launch position comes from the simulated wrist and the incoming and outgoing arcs are choreographed.
- 01:40.14–01:42.40. A full oblique turn pivots the body guide on the upper torso. The shoulder and head constraints carry the camera through the turn. The shutter shortens at peak speed.
- 01:42.16–01:45.10. The second impact buries the lens, then briefly exposes the slope. Near and far snow use a shared world-space flow. Each moving puff starts at a contact, carries some of the impact velocity and disperses along the contact normal. The time envelope still sets the overall visibility.
- 01:45.10–01:46.04. A whiteout hides the cut to a lower section of the mountain. The right glove hooks into the ice first and the left follows.
- 01:46.04–01:49. The body settles. The climber follows the eagle with his eyes. The near wing passes above the right glove.
- 01:49.7–01:51.05. A stress fracture grows across the snow. The ledge breaks away with both hands attached.
- 01:51.32–01:52.53. The right hand loses purchase and the left lets go. The body falls away from the cliff. The wind stops as the climber hits deep snow on the cut to black.
- 01:53.03–01:57. Loose grains settle, then the climber catches his breath and slowly exhales.

## The ledge

The final catch uses authored motion and two-bone inverse kinematics. Both gloves retain their original meshes, individual finger joints and materials. The camera, wrists, elbows and moving ice share a clock in [js/ledge.js](../js/ledge.js). The two sides of each rip use the same irregular boundary in [js/cornice.js](../js/cornice.js). The central piece and its two handholds share a rigid transform until the hands release.

The return flight uses the original feather rig, an additional flight path and reflected light from the snow. [js/spall.js](../js/spall.js) launches loose crystals, larger rotating ice chips and dust from the rim. It samples trajectories analytically for repeatable shutter blur and scrubbing. Both the catch and break are choreographed.

## Active ragdoll

During the scramble, a 13-point articulated body runs at a fixed 240 Hz in slope space. The 75 kg mass distribution, friction, drag and shear limits are artistic inputs. Gravity, joint constraints, surface contact and internal drives give a repeatable body trajectory. The forces on the hands react back through the shoulders and neck. A simulated head anchors the eye and the shoulder axis drives the roll. An intentional gaze bias keeps the reach readable. The tumble inherits the outgoing pose and velocity at 95.4 seconds.

The full simulation is cached when the scene loads. Contact onsets and failures, independent finger curl and skinned pad positions drive timed cuts and raised edges in the snow. The surface receives marks at 360 samples per second during a grip. This is a reduced model with a prescribed reach sequence and artist-selected grip budgets. It does not solve snow as a granular continuum.

## Tumble and impact controls

Between 01:35.4 and 01:45.1 a second 13-point rig runs in world space at 240 Hz. The shot guides the trunk and sets the intent of the arms. The joints respond to gravity, drives and collision forces. The camera rides the simulated head, with a bias toward the landing. The hands brace, shield the face and windmill at different phases in free flight. Five fingertip probes and a palm proxy per hand push on the wrist. The fingers flex independently under pressure and relax as the load drops. The contact model uses a local tangent to the snow surface and moving collision planes timed to the powder impacts. The latter approximate banks of moving snow. No grain-by-grain physics or independent rigid finger bones are assumed.
