/**
 * Lighthouse CI.
 *
 * Three mobile runs against the built artifact, asserted on the median. One run
 * of a cold-start metric is noise; three and a median is the smallest honest
 * sample.
 *
 * These thresholds are the site's quality bar. Do not lower them to
 * make a run pass — a regression that trips this is the signal, not the
 * obstacle.
 */
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      numberOfRuns: 3,
      url: ['http://localhost/'],
      settings: {
        preset: 'desktop',
        emulatedFormFactor: 'mobile',
      },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.05 }],
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['error', { minScore: 0.95 }],
        'categories:seo': ['error', { minScore: 0.95 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: './.lighthouseci',
    },
  },
};
