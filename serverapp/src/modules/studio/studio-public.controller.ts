import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Public } from "src/shared/decorators/public.decorator";
import { StudioService } from "./studio.service";
import { CreatePublicBookingRequestDto } from "./dto/booking.dto";

/**
 * Public booking surface (no account): resolved by the business slug or by
 * the opaque request token. Only businesses with `booking.enabled` answer.
 */
@Controller("api/studio/public")
export class StudioPublicController {
  constructor(private readonly studioService: StudioService) {}

  /** Follow-up page `/cita/<token>`: status + salon contact. */
  @Public()
  @Get("requests/:token")
  getRequest(@Param("token") token: string) {
    return this.studioService.getPublicBookingRequest(token);
  }

  /** Services and active staff the public booking form offers. */
  @Public()
  @Get(":slug/options")
  getOptions(@Param("slug") slug: string) {
    return this.studioService.getPublicBookingOptions(slug);
  }

  /** Creates a PENDING request; the merchant accepts or rejects it later. */
  @Public()
  @Post(":slug/requests")
  createRequest(
    @Param("slug") slug: string,
    @Body() body: CreatePublicBookingRequestDto,
  ) {
    return this.studioService.createBookingRequest(slug, body);
  }
}
