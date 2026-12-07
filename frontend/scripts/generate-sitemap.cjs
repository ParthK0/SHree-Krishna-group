const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://www.shree-krishna-transport.org';

const staticPages = [
  { url: '/', priority: '1.0', changefreq: 'daily' },
  { url: '/about', priority: '0.9', changefreq: 'monthly' },
  { url: '/book-truck', priority: '0.9', changefreq: 'weekly' },
  { url: '/routes', priority: '0.9', changefreq: 'weekly' },
  { url: '/track', priority: '0.8', changefreq: 'monthly' },
  { url: '/requirement-request', priority: '0.8', changefreq: 'monthly' },
  { url: '/register-truck', priority: '0.8', changefreq: 'monthly' },
  { url: '/contact', priority: '0.8', changefreq: 'monthly' },
  { url: '/blog', priority: '0.8', changefreq: 'weekly' },
  { url: '/terms-and-conditions', priority: '0.4', changefreq: 'yearly' },
  { url: '/privacy-policy', priority: '0.4', changefreq: 'yearly' },
  { url: '/cancellation-refund-policy', priority: '0.4', changefreq: 'yearly' },
];

const routeFiles = [
  '../src/data/routeRegistry.ts',
  '../src/data/additionalRoutes.ts',
  '../src/data/extendedCorridorRoutes.ts',
];

const slugSet = new Set();
for (const relPath of routeFiles) {
  const fullPath = path.join(__dirname, relPath);
  if (!fs.existsSync(fullPath)) continue;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const match of content.matchAll(/slug:\s*['"]([a-z0-9-]+-transport)['"]/gi)) {
    slugSet.add(match[1].toLowerCase());
  }
}
const routeSlugs = [...slugSet].sort();

const blogFilePath = path.join(__dirname, '../src/data/blogData.ts');
let blogSlugs = [];
if (fs.existsSync(blogFilePath)) {
  const blogContent = fs.readFileSync(blogFilePath, 'utf8');
  const blogSlugMatches = [...blogContent.matchAll(/slug:\s*['"]([^'"]+)['"]/g)];
  blogSlugs = [...new Set(blogSlugMatches.map((m) => m[1]))];
}

const today = new Date().toISOString().split('T')[0];

let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
`;

for (const page of staticPages) {
  xml += `  <url>
    <loc>${BASE_URL}${page.url}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>
`;
}

for (const slug of routeSlugs) {
  xml += `  <url>
    <loc>${BASE_URL}/${slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
`;
}

for (const slug of blogSlugs) {
  xml += `  <url>
    <loc>${BASE_URL}/blog/${slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
`;
}

xml += `</urlset>\n`;

const outPath = path.join(__dirname, '../public/sitemap.xml');
fs.writeFileSync(outPath, xml, 'utf8');
console.log(
  `Generated sitemap.xml with ${staticPages.length + routeSlugs.length + blogSlugs.length} URLs (${routeSlugs.length} routes, ${blogSlugs.length} blogs) at ${outPath}`
);
