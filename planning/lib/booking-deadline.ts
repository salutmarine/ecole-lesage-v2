export function bookingDeadlineMessage(startsAt: number, hours: number, now = Date.now()) {
    if (startsAt <= now || startsAt - now < hours * 3600000)
        return `Pour toute modification ou annulation à moins de ${hours} heures du début du cours, veuillez contacter notre service au +33 1 44 79 00 88.`
}
