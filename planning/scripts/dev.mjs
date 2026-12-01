import { spawn } from 'node:child_process'

const processes = [
    spawn(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.node.json', '--watch'], {
        stdio: 'inherit',
    }),
    spawn(process.execPath, [
        '--env-file-if-exists=.env', '--env-file-if-exists=.env.local',
        '--watch', '.node-build/server/index.js', '--dev',
    ], { stdio: 'inherit' }),
]

function stop() {
    for (const child of processes) child.kill()
}

process.once('SIGINT', stop)
process.once('SIGTERM', stop)
for (const child of processes) {
    child.once('error', (error) => {
        console.error(error)
        process.exitCode = 1
        stop()
    })
    child.once('exit', (code) => {
        if (code) process.exitCode = code
        stop()
    })
}
