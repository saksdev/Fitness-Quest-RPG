process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-fitness-quest';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');

const app = require('../app');
const User = require('../models/User');
const { SupportTicket } = require('../models/SupportTicket');

function matchesQuery(doc, query = {}) {
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!val.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    if (String(doc[key]) !== String(val)) return false;
  }
  return true;
}

function makeChain(valFn) {
  const chain = {
    select() { return chain; },
    sort(sortObj) {
      this._sort = sortObj;
      return chain;
    },
    then(resolve, reject) {
      try {
        let res = valFn();
        if (Array.isArray(res) && this._sort?.lastMessageAt) {
          res = [...res].sort(
            (a, b) => this._sort.lastMessageAt * (new Date(a.lastMessageAt) - new Date(b.lastMessageAt))
          );
        }
        resolve(res);
      } catch (err) {
        reject(err);
      }
    },
  };
  return chain;
}

describe('Support Chat APIs (Mocked Persistence Layer)', () => {
  let store;

  beforeEach(() => {
    store = { users: [], tickets: [] };

    User.findOne = (q) => makeChain(() => store.users.find((u) => matchesQuery(u, q)) || null);
    User.findById = (id) => makeChain(() => store.users.find((u) => String(u._id) === String(id)) || null);
    User.prototype.save = async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      const idx = store.users.findIndex((u) => String(u._id) === String(this._id));
      if (idx === -1) store.users.push(this);
      else store.users[idx] = this;
      return this;
    };

    SupportTicket.find = (q) => makeChain(() => store.tickets.filter((t) => matchesQuery(t, q)));
    SupportTicket.findOne = (q) => makeChain(() => store.tickets.find((t) => matchesQuery(t, q)) || null);
    SupportTicket.findById = (id) => makeChain(() => store.tickets.find((t) => String(t._id) === String(id)) || null);
    SupportTicket.prototype.save = async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      const idx = store.tickets.findIndex((t) => String(t._id) === String(this._id));
      if (idx === -1) store.tickets.push(this);
      else store.tickets[idx] = this;
      return this;
    };
  });

  async function registerAndLogin({ username, email, role = 'user' }) {
    const agent = request.agent(app);
    await agent.post('/signup').send({
      username,
      name: username.toUpperCase(),
      email,
      password: 'Password123',
      confirmPassword: 'Password123',
    });

    if (role === 'admin') {
      const user = store.users.find((u) => u.email === email);
      user.role = 'admin';
    }

    await agent.post('/login').send({ email, password: 'Password123' });
    return agent;
  }

  it('supports user ticket creation, follow-up, ownership protection, and admin replies', async () => {
    const userAgent = await registerAndLogin({
      username: 'player1',
      email: 'player1@example.com',
    });
    const otherAgent = await registerAndLogin({
      username: 'player2',
      email: 'player2@example.com',
    });
    const adminAgent = await registerAndLogin({
      username: 'admin1',
      email: 'admin@example.com',
      role: 'admin',
    });

    // User creates a new support chat
    const createRes = await userAgent.post('/api/support/tickets').send({
      subject: 'XP sync question',
      message: 'How does the weekly boss calculate damage?',
    });
    assert.equal(createRes.status, 201);
    const ticketId = createRes.body.ticket._id;
    assert.equal(createRes.body.ticket.status, 'open');
    assert.equal(createRes.body.ticket.unreadByAdmin, true);
    assert.equal(createRes.body.ticket.messages.length, 1);

    // Non-admin user is blocked from admin inbox
    const forbiddenRes = await userAgent.get('/api/support/admin/tickets');
    assert.equal(forbiddenRes.status, 403);

    // Another user cannot view or message player1's ticket
    const otherRead = await otherAgent.get(`/api/support/tickets/${ticketId}`);
    assert.equal(otherRead.status, 404);
    const otherMsg = await otherAgent
      .post(`/api/support/tickets/${ticketId}/messages`)
      .send({ message: 'Intruding' });
    assert.equal(otherMsg.status, 404);

    // Admin lists and replies to ticket
    const adminList = await adminAgent.get('/api/support/admin/tickets');
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.tickets.length, 1);

    const adminReply = await adminAgent
      .post(`/api/support/admin/tickets/${ticketId}/messages`)
      .send({ message: 'Boss damage equals XP earned from eligible workouts!' });
    assert.equal(adminReply.status, 201);
    assert.equal(adminReply.body.ticket.status, 'answered');
    assert.equal(adminReply.body.ticket.unreadByUser, true);
    assert.equal(adminReply.body.ticket.messages.length, 2);
    assert.equal(adminReply.body.ticket.messages[1].senderRole, 'admin');

    // Listing user tickets does NOT clear unreadByUser (background polling safe)
    const listBeforeRead = await userAgent.get('/api/support/tickets');
    assert.equal(listBeforeRead.status, 200);
    assert.equal(listBeforeRead.body.unreadCount, 1);
    assert.equal(listBeforeRead.body.tickets[0].unreadByUser, true);

    // User reads ticket -> clears unreadByUser, then replies back
    const userRead = await userAgent.get(`/api/support/tickets/${ticketId}`);
    assert.equal(userRead.status, 200);
    assert.equal(userRead.body.ticket.unreadByUser, false);

    const listAfterRead = await userAgent.get('/api/support/tickets');
    assert.equal(listAfterRead.status, 200);
    assert.equal(listAfterRead.body.unreadCount, 0);

    const userReply = await userAgent
      .post(`/api/support/tickets/${ticketId}/messages`)
      .send({ message: 'Thanks, that makes total sense!' });
    assert.equal(userReply.status, 201);
    assert.equal(userReply.body.ticket.status, 'open');
    assert.equal(userReply.body.ticket.unreadByAdmin, true);
    assert.equal(userReply.body.ticket.messages.length, 3);

    // Admin closes the ticket
    const closeRes = await adminAgent
      .patch(`/api/support/admin/tickets/${ticketId}/status`)
      .send({ status: 'closed' });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.body.ticket.status, 'closed');
  });
});
