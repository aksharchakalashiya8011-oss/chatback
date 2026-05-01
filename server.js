const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Predefined users
const USERS = {
    'user1': 'pass1',
    'user2': 'pass2'
};

// Track who is online
const onlineUsers = {}; // username -> socket.id

// Increase max payload size for images if needed, but Socket.io defaults are usually okay for < 1MB
io.on('connection', (socket) => {
    console.log('A connection attempt:', socket.id);
    let currentUser = null;

    socket.on('login', (data) => {
        const { username, password } = data;
        
        if (USERS[username] && USERS[username] === password) {
            if (onlineUsers[username]) {
                socket.emit('login_error', 'User is already logged in elsewhere.');
                return;
            }

            currentUser = username;
            onlineUsers[username] = socket.id;
            
            socket.join('private_chat');
            socket.emit('login_success', { username });

            const otherUser = username === 'user1' ? 'user2' : 'user1';
            if (onlineUsers[otherUser]) {
                io.to('private_chat').emit('status_update', {
                    message: `${currentUser} and ${otherUser} are both online!`,
                    ready: true
                });
            } else {
                socket.emit('status_update', {
                    message: `Waiting for ${otherUser} to come online...`,
                    ready: false
                });
            }
            console.log(`${username} logged in.`);
        } else {
            socket.emit('login_error', 'Invalid username or password.');
        }
    });

    socket.on('send_message', (message) => {
        if (currentUser) {
            socket.to('private_chat').emit('receive_message', {
                sender: currentUser,
                text: message
            });
        }
    });

    socket.on('send_image', (imageData) => {
        if (currentUser) {
            socket.to('private_chat').emit('receive_image', {
                sender: currentUser,
                image: imageData
            });
        }
    });

    socket.on('logout', () => {
        if (currentUser) {
            socket.leave('private_chat');
            delete onlineUsers[currentUser];
            socket.to('private_chat').emit('status_update', {
                message: `${currentUser} went offline.`,
                ready: false
            });
            console.log(`${currentUser} logged out.`);
            currentUser = null;
        }
    });

    socket.on('disconnect', () => {
        if (currentUser) {
            delete onlineUsers[currentUser];
            socket.to('private_chat').emit('status_update', {
                message: `${currentUser} went offline.`,
                ready: false
            });
            console.log(`${currentUser} disconnected.`);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
