import session from 'express-session';

export const userSessionMiddleware = session({
    name: 'user.sid',

    secret: process.env.SESSION_SECRET!,

    resave: false,
    saveUninitialized: false,
    rolling: true,

    cookie: {
        maxAge: 30 * 60 * 1000,
        httpOnly: true,
        // secure: process.env.NODE_ENV === 'production',
        secure: false,
        sameSite: 'lax',
        path: '/',
    },
});