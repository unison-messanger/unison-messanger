export interface JwtConfig {
    secret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
}

export interface ITokenPayload {
    userId: string;
    phone: string;
}