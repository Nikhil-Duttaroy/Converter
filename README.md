# Media File Converter

A modern web application for converting media files directly in your browser. Built with Next.js and FFmpeg, this application allows you to convert various audio, video, and image formats without uploading your files to any server.

## Features

- 🚀 Client-side file conversion using FFmpeg
- 📁 Supported output formats:
  - Images: JPG, JPEG, PNG, WebP, GIF, BMP, ICO, TIF, TIFF, TGA, SVG
  - Videos: MP4, M4V, MP4V, MOV, WebM, MKV, AVI, WMV, FLV, OGV, 3GP, 3G2, H.264
  - Audio (also from video): MP3, WAV, OGG, AAC, WMA, FLAC, M4A
- 💾 Maximum file size: 2GB
- 🔒 Privacy-focused: All conversion happens locally in your browser
- 🎨 Modern UI with drag-and-drop, progress, cancel and previews
- 📱 Responsive design for all devices
- ⚡ Fast conversion with optimized FFmpeg settings

## Tech Stack

- Next.js 15 (static export)
- React 19
- TypeScript
- FFmpeg.wasm
- TailwindCSS
- Radix UI Components

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- pnpm (recommended) or npm

### Installation

1. Clone the repository:
```bash
git clone https://github.com/Nikhil-Duttaroy/Converter.git
cd Converter
```

2. Install dependencies:
```bash
pnpm install
```

3. Start the development server:
```bash
pnpm dev
```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Building for Production

```bash
pnpm build   # writes the static site to out/
pnpm start   # serves out/ locally
```

There is no Next.js server in production. Deploy the contents of `out/` to any static host.

On Netlify, the security headers come from `netlify.toml`. On another host, configure the same headers there.

### Tests

```bash
pnpm exec playwright install firefox webkit   # once, and again after updating Playwright
pnpm test                                     # Chrome, Firefox and WebKit (Safari's engine)
pnpm test --project=chrome                    # one browser: chrome, firefox or webkit
```

The tests build the app, then convert real files to every offered format. Google Chrome must be installed.

WebKit is close to Safari but not identical, so check bigger changes in Safari itself as well.

## Usage

1. Drag and drop your files into the upload area or click to browse
2. Select the desired output format for each file, or one for all files
3. Click "Convert Files" to start the conversion
4. Download your converted files individually or all at once

## Supported Conversions

### Video Conversions
- H.264 encoding with optimized settings
- VP8 encoding for WebM format
- Various container formats (MP4, MOV, MKV, etc.)

### Audio Conversions
- AAC encoding with 128k bitrate
- MP3 encoding with 192k bitrate
- Vorbis encoding for OGG format

### Image Conversions
- Web-friendly formats (JPG, PNG, WebP)
- Vector graphics support (SVG)
- High-quality image processing

## Browser Support

This application uses FFmpeg.wasm, which requires a modern browser with WebAssembly support. The following browsers are supported:

- Chrome (recommended)
- Firefox
- Safari
- Edge

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

The FFmpeg engine, [`@ffmpeg/core`](https://www.npmjs.com/package/@ffmpeg/core), is not part of this repository. It is licensed under GPL-2.0-or-later and is downloaded from unpkg.com by the browser. If you host those files yourself, you are distributing them and the GPL's terms apply.

## Acknowledgments

- [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) for client-side media processing
- [Next.js](https://nextjs.org/) for the React framework
- [TailwindCSS](https://tailwindcss.com/) for styling
- [Radix UI](https://www.radix-ui.com/) for accessible components
