/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Disable build-time Google Fonts optimization. The plugin fetches/minifies the
  // stylesheet at build; in restricted-network build environments that request
  // fails and aborts the build. Fonts are still loaded via the <link> in layout.
  optimizeFonts: false,
};
export default nextConfig;
