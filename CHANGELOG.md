# Changelog

## Zither v0.1 — 2026-12-26
- Fix touch positions in windowed Safari when the touchscreen is not at the top of the desktop. Touches previously landed outside the page.
- Stay silent and ask to move the window when it is on another display. In Safari, moving the window away during a touch cancels that touch.
- Verified on a physical touchscreen with Safari 27.2 on macOS 27.2 (2026-12-26). The hint for a window on another display was not observed and remains unconfirmed.

## Zither v0 — 2026-12-26
- Add a separate touch instrument in `zither/` with guqin, yangqin and se. It is versioned independently from Air-Music Studio and does not use the camera or microphone.
- Play with a mouse, or with up to ten fingers on a Mac touchscreen through MultiTouchKit. Phones and tablets are not yet tested.

## v0.4.5
- Default to touch fingering without opening the playing overlay or requesting a microphone automatically.
- Map six touch-band centers and widths to the relative gaps of one measured D-key qudi. Increase the baseline spacing by 50%, keeping the existing adjustment menu.
- Offer octave thresholds 1/2 to 1/10, defaulting to 1/8. Document device-specific breath calibration as future work.
- Synthesize a warmer qudi-like normal register and a brighter bangdi-like upper register, keeping true octave transposition.

## v0.4.4
- Set flute touch width at 100% to 148.8 CSS px per normal band and 223.2 px for the left index. Preserve the 50–150% engineering adjustment and intentional overflow.
- Replace octave thresholds with 1/4 to 1/32 in steps of four in the denominator; default to 1/4.
- Suppress webpage touch-selection, drag and context-menu gestures, without disabling Android system navigation or native form controls.
- Clarify that the 55 ms same-finger and same-string interval is opt-in.
- Show front/rear camera presets before permission, then expose available device choices after permission.

## v0.4.3
- Open the experimental flute panel by default without requesting microphone access.
- Show the live microphone spectrum and a configurable high-to-mid frequency power threshold for sounding an octave higher with the same fingering.
- Use six translucent touch bands from the microphone edge, left to right in landscape. Temporarily scale all band widths from 50% to 150%; the left-index band remains 1.5× the width of each other band.
- Use a half-covered left-index hole and fully cover the other five while held, without a separate half-hole switch or latching touch buttons.
- Require a continuous 500 ms open-palm hold to stop the strings; allow plucking while the hold is still being timed.

## v0.4.2
- Add a bottom six-hole touch surface. Multi-touch presses update the panel buttons while the fingers are held, then restore the selected hole positions.
- Make half holes optional and off by default in both camera and screen modes.
- Use breath strength for volume and the octave harmonic while the selected holes determine the fundamental.
- Release the microphone and restore string playback and hand tracking when stopping or closing the flute panel. Preserve the selected string settings.

## v0.4.1
- Process and paint fresh camera frames, with a fallback for browsers without video frame callbacks. Pause camera processing in hidden tabs and discard stale gesture state before resuming.
- Reuse crossing state and group landmark drawing operations. Update tracking diagnostics less often than hand gestures.
- Skip flute frequency analysis for samples that cannot open or hold the breath gate. Keep full frequency analysis during calibration.
- Guard camera startup and frame callbacks against a completed stop or page navigation.

## v0.4
- Turn on pluck audio by default and unlock it on camera start. Make the 55 ms per-finger/string cooldown optional and off by default.
- Add open-palm string damping and chord-hold vibrato for a left-hand grip or a held screen button.
- Add an experimental flute with locally analysed microphone breath, six camera or screen finger holes, half-hole slides and an octave register.

## v0.3 — 2026-11-24
- Mirror off and joint labels on by default.
- Independent global any-hand / any-finger controls, default enabled; per-finger per-string cooldown and audio compression.
- 13 chords plus standard tuning, six active pitches, selectable via screen or air pads; persistent active chord, frequency display and audition.
- Portrait bottom / landscape left chord layout, 140 ms dwell, separate pluck area. Pure-logic checks run. [Pages deployment succeeded](https://github.com/xdxd-lab/air_music_studio/actions/runs/45381173185). Device validation remains pending.

## v0.2 — 2026-11-24
- Camera-only test and permission/environment diagnostics.
- Separate camera-stage and model-stage errors.
- User test: local Android content:// denied; HTTPS WebRTC control worked.
- Project renamed Air-Music Studio across published page titles, headings, filenames and documentation; references preserve external authors' titles.
- Static Pages entrypoint prepared and [deployed](https://github.com/xdxd-lab/air_music_studio/actions/runs/45371013539). Full on-device testing remains pending.

## v0.1
- Initial single-page camera/dual-hand landmark lab, optional six-string crossing and sound synthesis.
- Mirror, joint labels, finger coordinates, inference FPS and GPU/CPU fallback.
