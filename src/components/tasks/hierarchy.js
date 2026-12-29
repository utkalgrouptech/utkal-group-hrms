// Everyone below one person: their team, the teams of those people, and so on.
export const teamBelow = (people, id) => {
  const found = [];
  const look = (manager) =>
    people.forEach((person) => {
      if (person.manager?._id !== manager || person._id === id || found.includes(person)) return;
      found.push(person);
      look(person._id);
    });
  look(id);
  return found;
};

export const personLabel = (person, withSite) =>
  [`${person.name} (${person.employeeId})`, withSite && person.clientSite].filter(Boolean).join(", ");
