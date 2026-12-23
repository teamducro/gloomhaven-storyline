import ApiRepository from "./ApiRepository";

export default class PatronRepository extends ApiRepository {
    async list() {
        const response = await this.api.get('patrons');

        return response.data.data;
    }
}
