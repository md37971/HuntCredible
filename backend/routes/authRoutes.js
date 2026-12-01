import express from 'express';
import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import { getDb } from '../db.js';
const router = express.Router();

//Contains text@text.text. filters out whitespace and @ for first and last part of email.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sessionUser({ passwordHash, ...user }) {
    return user;
}

router.post("/register", async (req, res) => {
    const { email, password, firstName, lastName } = req.body ?? {};
    if ([email, password, firstName, lastName].some((value) => typeof value !== 'string' || !value.trim())) {
        return res.status(400).json({ statusCode: 400, statusMessage: "Bad Request", content: { message: "Email, password, first name and last name are required" } });
    }

    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ statusCode: 400, statusMessage: "Bad Request", content: { message: "Enter a valid email address" } });
    }

    // password must contain one number and one special char. also 8 in length
    if (password.length < 8 || !/\d/.test(password) || !/[^A-Za-z0-9\s]/.test(password)) {
        return res.status(400).json({ statusCode: 400, statusMessage: "Bad Request", content: { message: "Password must be at least 8 characters and include a number and a special character" } });
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ statusCode: 400, statusMessage: "Bad Request", content: { message: "Password must be 72 characters or fewer" } });
    }

    const users = getDb().collection('users');
    if (await users.findOne({ email })) {
        return res.status(409).json({ statusCode: 409, statusMessage: "Conflict", content: { message: "Email already in use" } });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();
    const user = { email, passwordHash, firstName: firstName.trim(), lastName: lastName.trim(), role: 'user', points: 0, createdAt: now };

    try {
        const { insertedId } = await users.insertOne(user);
        res.status(201).json({ statusCode: 201, statusMessage: "Created", content: { user: sessionUser({ ...user, _id: insertedId }) } })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ statusCode: 409, statusMessage: "Conflict", content: { message: "Email already in use" } });
        }
        console.error("Error registering user:", error);
        res.status(500).json({ statusCode: 500, statusMessage: "Internal Server Error", content: { message: "Failed to create account" } });
    }
});

router.post("/login", async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ statusCode: 400, statusMessage: "Bad Request", content: { message: "Email and password are required" } });
    }

    const user = await getDb().collection('users').findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ statusCode: 401, statusMessage: "Unauthorized", content: { message: "Invalid email or password" } });
    }

    req.session.user = sessionUser(user);
    res.json({ statusCode: 200, statusMessage: "OK", content: { user: req.session.user } });
});

router.post("/logout", (req, res) => {
    req.session.destroy(() => {
        res.json({ statusCode: 200, statusMessage: "OK", content: { message: "Logged out" } });
    });
});

router.get("/me", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ statusCode: 401, statusMessage: "Unauthorized", content: { message: "Not logged in" } });
    }
    const user = await getDb().collection('users').findOne({ _id: new ObjectId(req.session.user._id) });
    req.session.user = { ...req.session.user };
    res.json({ statusCode: 200, statusMessage: "OK", content: { user: req.session.user } });
});

router.delete("/me", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ statusCode: 401, statusMessage: "Unauthorized", content: { message: "Not logged in" } });
    }

    try {
        const db = getDb();
        const userObjectId = new ObjectId(req.session.user._id);
        const userIdString = userObjectId.toString();
        const ids = [userIdString, userObjectId];

        const user = await db.collection('users').findOne({ _id: userObjectId });
        if (!user) {
            return res.status(404).json({ statusCode: 404, statusMessage: "Not Found", content: { message: "User not found" } });
        }

        const parties = await db.collection('parties').find({ "members.userId": { $in: ids } }).toArray();

        for (const party of parties) {
            const remaining = party.members.filter((member) => member.userId.toString() !== userIdString);

            if (remaining.length === 0) {
                const partyIds = [party._id, party._id.toString()];
                const sessions = await db.collection('sessions').find({ partyId: { $in: partyIds } }).project({ _id: 1 }).toArray();
                const sessionIds = sessions.flatMap((session) => [session._id, session._id.toString()]);

                await db.collection('locations').deleteMany({ sessionId: { $in: sessionIds } });
                await db.collection('sessions').deleteMany({ partyId: { $in: partyIds } });
                await db.collection('messages').deleteMany({ partyId: { $in: partyIds } });
                await db.collection('pins').deleteMany({ partyId: { $in: partyIds } });
                await db.collection('parties').deleteOne({ _id: party._id });
                continue;
            }

            await db.collection('parties').updateOne(
                { _id: party._id },
                { $pull: { members: { userId: { $in: ids } } } }
            );

            const wasOwner = party.createdBy?.toString() === userIdString;

            if (wasOwner) {
                const nextOwner = [...remaining].sort((a, b) => new Date(a.joinedAt) - new Date(b.joinedAt))[0];

                await db.collection('parties').updateOne(
                    { _id: party._id },
                    { $set: { createdBy: nextOwner.userId, "members.$[next].role": "owner" } },
                    { arrayFilters: [{ "next.userId": nextOwner.userId }] }
                );
            }
        }

        await db.collection('sessions').updateMany(
            { participants: { $in: ids } },
            { $pull: { participants: { $in: ids } } }
        );
        await db.collection('locations').deleteMany({ userId: { $in: ids } });
        await db.collection('messages').deleteMany({ senderId: { $in: ids } });
        await db.collection('pins').deleteMany({ createdBy: { $in: ids } });

        await db.collection('userEntries').updateMany(
            { voters: { $in: ids } },
            { $pull: { voters: { $in: ids } }, $inc: { voteCount: -1 } }
        );
        await db.collection('userEntries').updateMany(
            { "reports.userId": { $in: ids } },
            [
                { $set: { reports: { $filter: { input: "$reports", cond: { $not: [{ $in: ["$$this.userId", ids] }] } } } } },
                { $set: { reportCount: { $size: "$reports" } } }
            ]
        );
        await db.collection('userEntries').deleteMany({ userId: { $in: ids } });
        await db.collection('leaderboard').deleteMany({ userId: { $in: ids } });

        await db.collection('users').deleteOne({ _id: userObjectId });

        req.session.destroy(() => {
            res.clearCookie('connect.sid');
            res.json({ statusCode: 200, statusMessage: "OK", content: { message: "Account deleted" } });
        });
    } catch (error) {
        console.error("Error deleting account:", error);
        res.status(500).json({ statusCode: 500, statusMessage: "Internal Server Error", content: { message: "Failed to delete account" } });
    }
});

export default router;