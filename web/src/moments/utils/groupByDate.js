const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
})

function dateKeyOf(isoDate) {
  return isoDate.slice(0, 10)
}

export function groupByDate(photos) {
  const groups = new Map()
  for (const photo of photos) {
    const key = dateKeyOf(photo.date)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(photo)
  }
  return Array.from(groups.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, groupPhotos]) => {
      const label = DATE_LABEL_FORMATTER.format(new Date(groupPhotos[0].date))
      return { key, label: label.charAt(0).toUpperCase() + label.slice(1), photos: groupPhotos }
    })
}
