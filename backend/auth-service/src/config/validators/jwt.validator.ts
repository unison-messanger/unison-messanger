import { IsString } from "class-validator";

export class JwtValidator {
    @IsString()
    public JWT_SECRET: string;

    @IsString()
    public JWT_ACCESS_EXPIRES_IN: string;

    @IsString()
    public JWT_REFRESH_EXPIRES_IN: string;
}