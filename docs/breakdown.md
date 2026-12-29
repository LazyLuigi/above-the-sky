# Source guide

Follow one shot from its animation controls to the shader or audio cue that completes it. Times in the film use seconds unless a module explicitly uses the 60 Hz clock.

[Overview](../README.md) · [Simulation notes](production.md) · [Export](../VIDEO.md)

[Shot sequence](#shot-sequence) · [Ridge and camera](#ridge-and-camera) · [Jets and pressure wave](#jets-and-pressure-wave) · [Snow and contact marks](#snow-and-contact-marks) · [Fall and recovery attempts](#fall-and-recovery-attempts)

## Shot sequence

<a id="film"></a>

### Playback and starting points

Start the film or jump to the flyby.

- [README.md](../README.md)

<a id="roles"></a>

### Opening geometry and camera path

Decode the foreground geometry and continue the opening camera path.

- [js/world.js · 673-717](../js/world.js#L673-L717)
- [js/summit.js · 888-999](../js/summit.js#L888-L999)

<a id="flinch"></a>

### The flinch and the axe release

Time the flinch and hand the axe from the glove to its simulated trajectory.

- [js/summit.js · 958-998](../js/summit.js#L958-L998)
- [js/walk.js · 221-236](../js/walk.js#L221-L236)
- [js/axe-trail.js · 157-177](../js/axe-trail.js#L157-L177)

<a id="friend"></a>

### Slab fracture

Separate the snow into moving plates as the crack spreads.

- [js/slab.js · 313-417](../js/slab.js#L313-L417)

<a id="reaches"></a>

### Four attempts to hold on

Compare the four grip windows and the conditions for letting go.

- [js/rescue-body.js · 140-164](../js/rescue-body.js#L140-L164)

<a id="drop"></a>

### Breaking the ledge

Move the ledge and both handholds in the same frame of reference.

- [js/ledge.js · 136-220](../js/ledge.js#L136-L220)
- [js/cornice.js · 223-232](../js/cornice.js#L223-L232)

<a id="sound"></a>

### Landing and breathing

Follow the snow impact into the final breath.

- [tools/sound/mix.py · 422-545](../tools/sound/mix.py#L422-L545)
- [tools/sound/breathing.py · 158-201](../tools/sound/breathing.py#L158-L201)

<a id="answer"></a>

### Shot timings

Trace the complete shot sequence.

- [README.md](../README.md)

## Ridge and camera

<a id="ridge"></a>

### Grid boundaries

Connect two grids without crossfading the terrain.

- [js/ridge.js · 17-72](../js/ridge.js#L17-L72)

<a id="png"></a>

### Geometry stored in PNGs

Unpack three 16-bit coordinates from pairs of RGB pixels.

- [js/world.js · 673-717](../js/world.js#L673-L717)

<a id="stitch"></a>

### Stitching and material blending

Bridge the two edge loops and blend the materials across the join.

- [js/ridge.js · 55-93](../js/ridge.js#L55-L93)

<a id="steps"></a>

### Foot placement and knees

Use preselected footprints to set boot angle and solve knee placement.

- [js/walk.js · 3-165](../js/walk.js#L3-L165)

<a id="horizon"></a>

### Panorama depth

Preserve the skyline while approximating depth in the distant panorama.

- [js/world.js · 543-608](../js/world.js#L543-L608)

<a id="turn"></a>

### Transition to the walk

Continue the final camera turn as the procedural walk takes over.

- [js/summit.js · 888-999](../js/summit.js#L888-L999)

## Jets and pressure wave

<a id="boom"></a>

### Sampling the wake

Sample the air behind a moving jet.

- [js/jets.js · 488-596](../js/jets.js#L488-L596)

<a id="clock"></a>

### Local time along the trail

Convert distance along the wake to the time of passage.

- [js/jets.js · 437-561](../js/jets.js#L437-L561)
- [js/summit.js · 121-147](../js/summit.js#L121-L147)

<a id="cone"></a>

### Vapor and wingtip vortices

Integrate the vapor volume and resolve narrow wingtip vortices.

- [js/vapor.js · 91-111](../js/vapor.js#L91-L111)

<a id="shock"></a>

### Pressure wave and camera shake

Synchronize the distortion ring with the camera response.

- [js/jets.js · 593-596](../js/jets.js#L593-L596)
- [js/summit.js · 964-998](../js/summit.js#L964-L998)

<a id="powder"></a>

### Wind-driven powder

Compute powder displacement from two samples of accumulated wind.

- [js/snow.js · 16-86](../js/snow.js#L16-L86)
- [js/snow.js · 249-346](../js/snow.js#L249-L346)

## Snow and contact marks

<a id="snow"></a>

### The axe track

Attach the ice axe groove to the moving surface.

- [js/slab.js · 215-237](../js/slab.js#L215-L237)

<a id="glints"></a>

### Crystal reflections

Calculate view-dependent glints from randomly tilted facets.

- [js/world.js · 725-726](../js/world.js#L725-L726)

<a id="ice"></a>

### Blue ice and grain

Combine projected grain, an ice mask and scattered light.

- [js/world.js · 627-669](../js/world.js#L627-L669)
- [js/world.js · 733-746](../js/world.js#L733-L746)

<a id="groove"></a>

### Groove depth and normals

Displace the mesh along the ice axe track and reconstruct the surface normal.

- [js/axe-trail.js · 21-96](../js/axe-trail.js#L21-L96)

<a id="pieces"></a>

### Tracks on fractured snow

Apply the groove before moving each fractured piece.

- [js/slab.js · 52-179](../js/slab.js#L52-L179)
- [js/slab.js · 215-237](../js/slab.js#L215-L237)

<a id="marks"></a>

### Fingertip trails

Sample the fingers and encode cuts, rims and times in one texture.

- [js/scramble.js · 130-188](../js/scramble.js#L130-L188)
- [js/snow-shelf.js · 30-93](../js/snow-shelf.js#L30-L93)

## Fall and recovery attempts

<a id="fall"></a>

### Switching solvers

Stage the fall and transition between motion systems.

- [js/fall.js · 174-226](../js/fall.js#L174-L226)

<a id="spring"></a>

### Grip forces and arm reach

Compute wrist resistance and reach limits.

- [js/rescue-body.js · 99-164](../js/rescue-body.js#L99-L164)

<a id="speed"></a>

### Measuring the effect of grip

Sample the body velocity with and without grip forces.

- [js/rescue-body.js · 198-225](../js/rescue-body.js#L198-L225)

<a id="brace"></a>

### Finger pressure

Drive hand poses and react to contact pressure.

- [js/tumble.js · 245-287](../js/tumble.js#L245-L287)
- [js/tumble.js · 348-372](../js/tumble.js#L348-L372)

<a id="roll"></a>

### Torso roll and head motion

Roll the torso and carry the camera with the simulated head.

- [js/tumble.js · 385-419](../js/tumble.js#L385-L419)
- [js/fall.js · 112-156](../js/fall.js#L112-L156)

<a id="holds"></a>

### Handholds in moving ice

Keep the right and left glove attached to the moving ice until release.

- [js/ledge.js · 136-220](../js/ledge.js#L136-L220)

<a id="last"></a>

### Asymmetric release

Offset the two releases by 130 milliseconds.

- [js/ledge.js · 136-149](../js/ledge.js#L136-L149)
