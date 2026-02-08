# Responsive Design - Mobile & Tablet Optimization

## Overview

SplitSplit has been fully optimized for mobile and tablet devices with responsive breakpoints and device-specific enhancements.

## Breakpoints

### Desktop (Default)
- **Screen width**: > 1024px
- Full two-column layout (Receipt Pane + Chat Pane side by side)

### Tablet
- **Screen width**: 768px - 1024px
- Slightly reduced padding and font sizes
- Grid layouts adjusted for better fit
- Two-column layout maintained

### Mobile
- **Screen width**: 480px - 768px
- Single column layout (stacked vertically)
- Receipt Pane on top, Chat Pane on bottom
- Optimized touch targets (minimum 44px height)
- Larger, more readable fonts
- Sticky input bar for better UX

### Small Mobile
- **Screen width**: < 480px
- Further reduced spacing and padding
- Compact layout while maintaining readability
- Optimized for one-handed use

### Landscape Mode (Phones)
- **Screen height**: < 500px in landscape
- Compressed header
- Optimized vertical space usage

## Key Responsive Features

### Mobile-Specific Optimizations

1. **Touch-Friendly Interface**
   - Minimum 44px touch target size for all interactive elements
   - Prevents accidental double-tap zoom
   - Better tap response

2. **iOS Safari Compatibility**
   - Safe area support for notched devices (iPhone X and newer)
   - Proper viewport height handling
   - 16px base font size to prevent auto-zoom on input focus

3. **Layout Adaptations**
   - Vertical stacking of panes instead of side-by-side
   - Full-width inputs for easier editing
   - Sticky chat input bar at bottom for easy access
   - No horizontal scrolling

4. **Visual Improvements**
   - Hidden scrollbars on mobile for cleaner look
   - Adjusted shadows and spacing
   - Single-column summary cards
   - Theme color for browser chrome

### Tablet Optimizations

1. **Balanced Layout**
   - Maintains two-column layout
   - Slightly reduced spacing for better fit
   - Adjusted grid columns for summaries

2. **Font Sizing**
   - Proportionally scaled fonts
   - Maintains readability without taking too much space

### Component-Specific Changes

#### App Header
- **Mobile**: Stacks vertically, reduced padding
- **Tablet**: Slightly compressed
- **Landscape**: Minimal header, hides subtitle

#### Receipt Pane
- **Mobile**:
  - Full-width item inputs
  - Stacked item name and price
  - Larger price display
  - Smaller chips for assignees
- **Tablet**: Moderate spacing reduction

#### Chat Pane
- **Mobile**:
  - No left border (top border instead)
  - Messages take up 90% width
  - Single-column summary cards
  - Sticky input with shadow
- **Tablet**: Adjusted message width (85%)

## Testing on Different Devices

### To Test Responsive Design:

1. **Using Browser DevTools** (Recommended for quick testing)
   ```
   - Open http://localhost:3002
   - Press F12 or Cmd+Option+I (Mac)
   - Click the device toolbar icon (phone/tablet icon)
   - Select different devices from dropdown:
     * iPhone SE (375px)
     * iPhone 12 Pro (390px)
     * iPad Air (820px)
     * iPad Pro (1024px)
   - Test both portrait and landscape
   ```

2. **Using Real Devices**
   - Get your local IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
   - On your phone/tablet browser: `http://YOUR_IP:3002`
   - Example: `http://192.168.1.100:3002`

3. **Responsive Design Mode in Browser**
   - Chrome: DevTools > Toggle Device Toolbar
   - Firefox: Tools > Browser Tools > Responsive Design Mode
   - Safari: Develop > Enter Responsive Design Mode

## Progressive Web App (PWA) Support

The app includes meta tags for better mobile experience:
- `theme-color`: Matches browser chrome to app color
- `apple-mobile-web-app-capable`: Full-screen on iOS home screen
- `viewport-fit=cover`: Proper display on notched devices

## Future Enhancements

Potential additions for even better mobile experience:
1. Service Worker for offline support
2. Install prompt for "Add to Home Screen"
3. Touch gestures (swipe to switch panes)
4. Dark mode toggle
5. Haptic feedback on interactions

## Browser Support

Tested and optimized for:
- ✅ Chrome (Mobile & Desktop)
- ✅ Safari (iOS & macOS)
- ✅ Firefox (Mobile & Desktop)
- ✅ Edge (Mobile & Desktop)

## CSS Media Query Reference

```css
/* Tablet */
@media (max-width: 1024px) { ... }

/* Mobile */
@media (max-width: 768px) { ... }

/* Small Mobile */
@media (max-width: 480px) { ... }

/* Landscape Phone */
@media (max-height: 500px) and (orientation: landscape) { ... }
```

## Files Modified

- [client/index.html](client/index.html) - Added mobile meta tags
- [client/src/index.css](client/src/index.css) - Mobile optimizations & safe areas
- [client/src/App.css](client/src/App.css) - Header responsive styles
- [client/src/components/ReceiptPane.css](client/src/components/ReceiptPane.css) - Receipt pane responsive design
- [client/src/components/ChatPane.css](client/src/components/ChatPane.css) - Chat pane responsive design
