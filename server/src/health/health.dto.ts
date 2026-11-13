export class HealthDto {
  /** Overall API status */
  status!: 'ok';

  /** Whether the database answered a test query */
  database!: boolean;
}
