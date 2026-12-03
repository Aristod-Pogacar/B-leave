import session from 'express-session';

export const securitySessionMiddleware = session({
    name: 'security.sid',

    secret: process.env.SECURITY_SESSION_SECRET!,

    resave: false,
    saveUninitialized: false,
    rolling: true,

    cookie: {
        maxAge: 5 * 60 * 60 * 1000,
        httpOnly: true,
        // secure: process.env.NODE_ENV === 'production',
        secure: false,
        sameSite: 'lax',
        path: '/security-account',
    },
});