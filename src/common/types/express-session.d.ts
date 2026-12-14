import 'express-session';
import { SecurityRole } from '../../security-account/entities/security-account.entity';

declare module 'express-session' {
    interface SessionData {
        user?: any;

        securityAccount?: {
            id: string;
            username: string;
            name: string;
            firstname?: string;
            email?: string;
            telephone?: string;
            role: SecurityRole;
        };
    }
}