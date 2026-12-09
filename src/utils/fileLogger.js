// CS08 - Tricycle Fare Tracking System
// Course: ELEC 3 - Node.js
// Contributor: JesseZero2
// Date: December 6, 2026
// Description: Callback-based file logging

import { mkdir, appendFile } from 'node:fs';

const logDirectory = new URL(
    '../../logs/',
    import.meta.url
);

const logFile = new URL(
    'activity.log',
    logDirectory
);

export function writeActivityLog(activity) {
    const entry = JSON.stringify({
        timestamp: new Date().toISOString(),
        ...activity
    }) + '\n';

    // Cloud filesystems are ephemeral; production defaults to platform-collected stdout.
    if (process.env.NODE_ENV === 'production') { process.stdout.write(entry); return; }

    mkdir(logDirectory, { recursive: true }, (error) => {
        if (error) {
            console.error('Log directory error:', error.code);
            return;
        }

        appendFile(logFile, entry, 'utf8', (error) => {
            if (error) {
                console.error('File logging error:', error.code);
            }
        });
    });
}
