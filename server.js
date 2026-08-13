require('dotenv').config();

const express = require('express');
const app = express();
const cors = require('cors');

// Allow requests only from your frontend origin
// app.use(cors({ origin: '*' }));
const allowedOrigins = [
  'https://port8080-workspaces-ws-9eisk.us10.trial.applicationstudio.cloud.sap',
  'https://port8081-workspaces-ws-9eisk.us10.trial.applicationstudio.cloud.sap',
  'https://varunmohan766.github.io',
  'https://myapp.netlify.app',
  'https://vacations-phil-eye-item.trycloudflare.com/'
];
app.use(cors({
  origin: function(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
	//console.log('reach here');
      callback(null, true); // allow
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));

app.use(express.json());

// Example route
app.get('/', (req, res) => {
  res.send('Hello from backend!');
});

app.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
});

app.listen(process.env.PORT, () => {
        console.log(`Server running on port ${process.env.PORT}`);
});

app.get('/', (req, res) => {
    res.json({
        status: 'API Running'
    });
});

// start of client changes
const testResto = require("./clients/testResto/api");
const clientA = require("./clients/clientA/api");

app.use("/api/testResto",testResto);
app.use("/api/clientA",clientA);
// end of client changes