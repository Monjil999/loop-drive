# Loop Drive

3D table tennis in the browser. Your phone is the paddle.

- Play the computer, or tap **Two players** and send the link. The other player opens it and joins; no account needed.
- **TV view** turns the picture horizontal for mirroring. **Use another screen** gives a link that shows the match on any browser, with one or two points of view.

Phones connect to each other directly (WebRTC). [PeerJS](https://peerjs.com)'s public service introduces them. When a direct link is blocked, game moves go through a public MQTT relay (EMQX or HiveMQ) instead; no personal data is sent.

Built with three.js (MIT), PeerJS (MIT) and qrcode-generator (MIT). Body meshes are made from the MakeHuman base mesh (CC0).
