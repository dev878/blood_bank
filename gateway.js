const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());

// Health check for Render
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'api-gateway' }));

// Helper function to create proxy routes
const proxy = (target) => createProxyMiddleware({ 
    target, 
    changeOrigin: true,
    onError: (err, req, res) => {
        console.error(`Proxy Error to ${target}:`, err.message);
        if (!res.headersSent) {
            res.status(502).json({ error: 'Service Unavailable', details: err.message });
        }
    }
});

// Proxy rules mirroring the local Vite configuration
app.use('/api/auth', proxy('http://localhost:3001'));
app.use('/api/donors', proxy('http://localhost:3001'));

app.use('/api/inventory', proxy('http://localhost:3002'));
app.use('/api/donations', proxy('http://localhost:3002'));

app.use('/api/hospitals', proxy('http://localhost:3003'));
app.use('/api/requests', proxy('http://localhost:3003'));

app.use('/api/notifications', proxy('http://localhost:3004'));

app.listen(PORT, () => {
    console.log(`API Gateway listening on public port ${PORT}`);
    console.log(`Forwarding traffic to internal microservices...`);
});
