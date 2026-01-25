const express = require('express');
const request = require('supertest');
const { configureSecurity } = require('../src/config/security'); // chemin vers ton fichier

describe('configureSecurity middleware', () => {
  let app;

  beforeEach(() => {
    app = express();
    configureSecurity(app);

    // Route test simple
    app.get('/test', (req, res) => res.json({ ok: true }));
  });

  test('applique les headers CORS corrects', async () => {
    const res = await request(app)
      .get('/test')
      .set('Origin', 'http://localhost:8081');
    
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test('rate limit bloque après 100 requêtes', async () => {
    for (let i = 0; i < 100; i++) {
      const res = await request(app).get('/test');
      expect(res.status).toBe(200);
    }

    // 101e requête doit être bloquée
    const res = await request(app).get('/test');
    expect(res.status).toBe(429);
    expect(res.text).toBe('Trop de requêtes, veuillez réessayer plus tard.');
  });
});
