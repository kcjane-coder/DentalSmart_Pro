
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table) {

            $table->foreignId('discount_id')
                ->nullable()
                ->after('service_id')
                ->constrained('discounts', 'discount_id')
                ->nullOnDelete();

            $table->decimal('original_price', 10, 2)->nullable();

            $table->decimal('discount_percentage', 5, 2)->default(0);

            $table->decimal('discount_amount', 10, 2)->default(0);

            $table->decimal('final_price', 10, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {

            $table->dropForeign(['discount_id']);

            $table->dropColumn([
                'discount_id',
                'original_price',
                'discount_percentage',
                'discount_amount',
                'final_price'
            ]);
        });
    }
};
