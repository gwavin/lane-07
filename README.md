# Lane 07

[Play Lane 07](https://gwavin.github.io/lane-07/)

A 10 m air pistol game for WebXR, desktop and touchscreens. Shoot a ten-shot series and check the score monitor for your grouping. The maximum score is 100. Start with the enlarged 3× target or choose 1× before the first shot for standard dimensions.

## Meta Quest

Open the play link in Quest Browser, use the Touch controllers and select **Enter VR**. Allow VR access if prompted. Make sure you have space to reach forwards. The virtual bench cannot support your weight.

| Control | Action |
| --- | --- |
| Hold the side grip beside the wooden handle | Pick up the pistol with either hand |
| Index trigger | Take one shot |
| Release the side grip | Return the pistol to its stand |
| Thumbstick up or down | Adjust the grip angle |
| A or X | Switch target size before the first shot with the pistol down, or start a new series after ten shots |
| B or Y | Re-centre the bench |

## Desktop and touch

Select **Pick up pistol**. Move the mouse to aim and click to shoot. Press Space to lower the pistol. On a touchscreen, drag to aim and tap to shoot.

The game uses a straight sight line, automatic reloading and whole-ring scoring. Scores stay in memory for the current session. The standalone `index.html` includes Three.js and its licence. No build step is required.

## Credits

- **3D Range Assistant character (`assets/assistant-3d.glb`):** Based on `anime-gamer-girl.glb` from [Mint's Free Animated 3D Characters](https://github.com/mintdotgg/free-animated-3d-characters) (CC0 1.0 Public Domain), recoloured and optimised for WebXR.
- **3D Engine & Loader:** [Three.js](https://threejs.org/) r170 (MIT Licence).
