Vision:
-------
A 9w by 11h LED matrix display that can be used as digital clock, audio visualizer, and more. The display is controlled by an ESP32 microcontroller

Modes:
1. Animated art piece: 
 - display a animated arts/visualizations on the LED matrix display. There will be multiple animations, will have some pre made animations
2. Audio visualizer:
 - display a audio visualizer on the LED matrix display. The audio will be captured by a microphone and processed by the ESP32 microcontroller, There will be multiple styles of audio visualizers
3. Digital clock:
 - display a digital clock on the LED matrix display. The time will be fetched from the internet using NTP protocol and displayed on the LED matrix display. There will be multiple styles of digital clocks. Some will also show weather information via scrolling texts or schaning screens/
4. Pomodoro timer:
 - display a pomodoro timer on the LED matrix display. There will be pre defines timer and rest time. Again multiple styles of pomodoro timers will be available. Buzzer module will be used to alert the user when the timer is up.
5. Text display:
 - display a 2 lines of text with one row of gap in between with horizontal marquee effect on the LED matrix display or display 2 characters with vertical marquee effect on the LED matrix display.
6. Custom mode:
 - This is the most interesting mode. In this mode a web browser will be connected to the ESP32 microcontroller via WiFi and it will send all the data via wifi and esp32 will simply read it  and display it on the LED matrix display. It can be used to we can play games or do heavy processing on a computer and send the data to the ESP32 microcontroller via WiFi and it will display it on the LED matrix display. This mode will be used to display any kind of data on the LED matrix display. The data can be in the form of text, images, videos, or even games. The possibilities are endless.

if a mode needs wifi connection and it fails play the buzeer and flash some red colors

Touch pins(built-in capacitive touch pins): 
- timer_reset_pin: GPIO4 // start or reset the timer module. works when in pomodoro timer mode
- mode_change_pin: GPIO13 // change the mode of the display. works in all modes
- mode_next_pin: GPIO14 // change the style of the current mode. works in all modes
[there will also be controls for these in beb ui]


Available on computers connected to same WiFi network in this address: http://esp32display.local
Saves configs in esp32 flash memory so that it can be used even after power off and on.
unless it was on Pomodoro time or Custom mode then it starts in Animated art piece mode. but brightness will be same as it was before power off.

Web app features: 
- reads current config in esp32
- change max brightness of the display
- change the mode of the display
- change the style of the current mode
- play games on the display
- add/remove texts to be displayed on the display

Basic website design guidelines:
[Can use any tech stack - create in /web folder]
1. Mobile-first, responsive design – optimized for phones but works well on desktop.
2. Dark theme with a modern, minimal aesthetic and vibrant accent colors.
3. Simple dashboard showing device connection status, live LED preview, current mode, and brightness.
4. Visual mode selection using attractive cards with icons and small previews.
5. Mode-specific settings – show only relevant controls for the currently selected mode.
6. LED Matrix Studio – dedicated interface for pixel editing, animations, games, and custom content.
7. Easy navigation – bottom navigation on mobile and sidebar on desktop.
8. Large touch-friendly controls – minimum 44px touch targets, accessible sliders, and buttons.
9. Real-time synchronization – UI automatically reflects changes made through physical touch controls or another browser.
10. Persistent settings – clearly distinguish saved configurations from temporary changes.
11. Responsive feedback – loading, connected, disconnected, success, and error states.
12. Previews – show live previews of animations, visualizers, and text before applying them to the display.
13. Controllers for games and interactive content – on-screen buttons, joysticks, or swipe gestures for controlling games or custom content.


Most important: Is is a ws2812b led display so it styles must be super fun, colorful, vibrant and some standtard more sublt styles