import { person, type Role } from "@/team/staff";

export const Name = ({ id }: { id: Role }) => <b className="font-semibold whitespace-nowrap" style={{ color: person(id).ink }}>{person(id).name}</b>;
