import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { createRentalStore } from "../../database/rentals";

export const rentals = createRentalStore(prisma, application);
