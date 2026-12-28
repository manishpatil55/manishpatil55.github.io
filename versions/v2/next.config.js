/** @type {import('next').NextConfig} */

const nextConfig = {
    output: 'export',
    basePath: '/v2',
    assetPrefix: '/v2',
    images: {
        unoptimized: true,
    },
    compiler: {
        styledComponents: true,
    },
};

module.exports = nextConfig;
