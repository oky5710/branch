/** @type {import("next").NextConfig} */
const config = {
  async headers() {
    return [{
      source: "/account",
      headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }],
    }];
  },
};
export default config;
