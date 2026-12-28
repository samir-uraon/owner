const nextConfig = {
  cacheComponents: true,

  experimental: {
    agentFeedback: true,
  },

  reactCompiler: true,

  allowedDevOrigins: ["172.18.1.120"],

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;