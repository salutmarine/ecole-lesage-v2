import { sessionUser } from '../../../../lib/auth.js'

export async function GET(req: Request) {
    const user = await sessionUser(req)
    return Response.json(
        user && {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
        },
    )
}
